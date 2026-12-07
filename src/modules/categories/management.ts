import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { withSerializableRetry } from '@/lib/serializable';
import { iconBackgroundFor } from './colors';

export const categoryType = z.enum(['EXPENSE', 'INCOME']);
export const categoryInput = z
    .object({
        name: z.string().trim().min(1).max(100),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        icon: z.enum([
            'shopping-cart',
            'house',
            'car-front',
            'heart',
            'ellipsis',
            'wallet',
            'briefcase',
            'trending-up',
            'arrow-left-right',
        ]),
    })
    .strict();
export const command = z.discriminatedUnion('action', [
    z.object({ action: z.literal('create'), type: categoryType, category: categoryInput }).strict(),
    z.object({ action: z.literal('edit'), id: z.string().min(1), category: categoryInput }).strict(),
    z.object({ action: z.literal('delete'), id: z.string().min(1), moveTo: z.string().min(1).optional() }).strict(),
    z.object({ action: z.literal('reorder'), type: categoryType, ids: z.array(z.string().min(1)).max(1000) }).strict(),
]);
/** The icon background is always derived from the category color (#197). */
function withIconBackground(category: z.infer<typeof categoryInput>) {
    return { ...category, iconBackground: iconBackgroundFor(category.color) };
}
export class CategoryConflict extends Error {}
export class CategoryMissing extends Error {}
const select = {
    id: true,
    name: true,
    type: true,
    color: true,
    iconBackground: true,
    icon: true,
    sortOrder: true,
} as const;
export type ManagedCategory = Prisma.CategoryGetPayload<{ select: typeof select }>;

export function listManagedCategories(db: Pick<PrismaClient, 'category'>, userId: string) {
    return db.category.findMany({
        where: { userId },
        select,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
}
export function validateOrder(existing: string[], requested: string[]) {
    if (
        existing.length !== requested.length ||
        new Set(requested).size !== requested.length ||
        requested.some((id) => !existing.includes(id))
    ) {
        throw new CategoryConflict('A lista mudou. Atualize e tente novamente.');
    }
}
export async function manageCategory(db: PrismaClient, userId: string, input: unknown) {
    const data = command.parse(input);
    return withSerializableRetry(() =>
        db.$transaction(
            async (tx) => {
                if (data.action === 'create') {
                    const last = await tx.category.aggregate({
                        where: { userId, type: data.type },
                        _max: { sortOrder: true },
                    });
                    await tx.category.create({
                        data: {
                            userId,
                            type: data.type,
                            ...withIconBackground(data.category),
                            sortOrder: (last._max.sortOrder ?? -1) + 1,
                        },
                    });
                } else if (data.action === 'reorder') {
                    const existing = await tx.category.findMany({
                        where: { userId, type: data.type },
                        select: { id: true },
                    });
                    validateOrder(
                        existing.map((row) => row.id),
                        data.ids,
                    );
                    for (const [sortOrder, id] of data.ids.entries()) {
                        await tx.category.update({ where: { id, userId }, data: { sortOrder } });
                    }
                } else {
                    const row = await tx.category.findFirst({
                        where: { id: data.id, userId },
                        select: {
                            id: true,
                            _count: { select: { expenses: true, incomes: true, transactions: true, budgets: true } },
                        },
                    });
                    if (!row) throw new CategoryMissing('Categoria não encontrada.');
                    if (data.action === 'edit') {
                        await tx.category.update({
                            where: { id: row.id, userId },
                            data: withIconBackground(data.category),
                        });
                    } else {
                        if (data.moveTo) await moveRecords(tx, userId, row.id, data.moveTo);
                        else if (Object.values(row._count).some((count) => count > 0))
                            throw new CategoryConflict(
                                'Categoria em uso. Reclassifique os registros antes de excluir.',
                            );
                        await tx.category.delete({ where: { id: row.id, userId } });
                    }
                }
                return listManagedCategories(tx, userId);
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}

/**
 * Moves every record of one category to another of the same type, before a delete.
 * Budgets move only to months where the target has none; elsewhere the target keeps
 * its own and the source's budget is removed with the category.
 */
async function moveRecords(tx: Prisma.TransactionClient, userId: string, fromId: string, toId: string) {
    const [from, to] = await Promise.all(
        [fromId, toId].map((id) => tx.category.findFirst({ where: { id, userId }, select: { id: true, type: true } })),
    );
    if (!from || !to || from.id === to.id || from.type !== to.type)
        throw new CategoryConflict('Escolha outra categoria do mesmo tipo.');
    const where = { userId, categoryId: from.id };
    const data = { categoryId: to.id };
    await tx.expense.updateMany({ where, data });
    await tx.income.updateMany({ where, data });
    await tx.transaction.updateMany({ where, data });
    const taken = await tx.categoryBudget.findMany({ where: { userId, categoryId: to.id }, select: { period: true } });
    await tx.categoryBudget.updateMany({
        where: { ...where, period: { notIn: taken.map((b) => b.period) } },
        data,
    });
}

export type CategoryUsageRecord = {
    kind: 'expense' | 'income' | 'transaction';
    id: string;
    description: string;
    amountInCents: string;
    date: string | null;
};
export type CategoryUsage = {
    counts: { expenses: number; incomes: number; transactions: number; budgets: number };
    records: CategoryUsageRecord[];
};
const USAGE_LIMIT = 50;

/** What still points at a category: the counts and the most recent records, for the delete dialog. */
export async function getCategoryUsage(
    db: Pick<PrismaClient, 'category' | 'expense' | 'income' | 'transaction'>,
    userId: string,
    id: string,
): Promise<CategoryUsage> {
    const row = await db.category.findFirst({
        where: { id, userId },
        select: { _count: { select: { expenses: true, incomes: true, transactions: true, budgets: true } } },
    });
    if (!row) throw new CategoryMissing('Categoria não encontrada.');
    const where = { userId, categoryId: id };
    const take = USAGE_LIMIT;
    const [expenses, incomes, transactions] = await Promise.all([
        db.expense.findMany({
            where,
            take,
            orderBy: [{ date: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
            select: { id: true, description: true, amountInCents: true, date: true },
        }),
        db.income.findMany({
            where,
            take,
            orderBy: [{ date: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
            select: { id: true, description: true, type: true, amountInCents: true, date: true },
        }),
        db.transaction.findMany({
            where,
            take,
            orderBy: { occurredAt: 'desc' },
            select: { id: true, description: true, amountInCents: true, occurredAt: true },
        }),
    ]);
    const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
    const records: CategoryUsageRecord[] = [
        ...expenses.map((e) => ({
            kind: 'expense' as const,
            id: e.id,
            description: e.description,
            amountInCents: e.amountInCents.toString(),
            date: day(e.date),
        })),
        ...incomes.map((i) => ({
            kind: 'income' as const,
            id: i.id,
            description: i.description || 'Entrada',
            amountInCents: i.amountInCents.toString(),
            date: day(i.date),
        })),
        ...transactions.map((t) => ({
            kind: 'transaction' as const,
            id: t.id,
            description: t.description,
            amountInCents: t.amountInCents.toString(),
            date: day(t.occurredAt),
        })),
    ]
        .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
        .slice(0, USAGE_LIMIT);
    return { counts: row._count, records };
}
