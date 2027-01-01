import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { NotFoundError } from '@/lib/errors';
import { monthIndex, periodStart } from '@/lib/period';
import { withSerializableRetry } from '@/lib/serializable';
import { requireOwnedCategory } from '@/modules/categories/ownership';
import { repeatsEveryMonth } from '@/modules/ledger/charges';
import { findLaterCharges } from './imported-series';
import { firstChargeMonth, fromMonthSchema, splitExpense } from './split';

export const expenseCategorySchema = z
    .object({
        /** `from`: the month on screen, which an expense that repeats every month changes from. */
        items: z
            .array(z.object({ id: z.string().trim().min(1), from: fromMonthSchema.optional() }).strict())
            .min(1)
            .max(100),
        categoryId: z.string().trim().min(1).nullable(),
    })
    .strict()
    .refine(({ items }) => new Set(items.map((item) => item.id)).size === items.length);

/**
 * Moves expenses to one category (or none), all or nothing. Like any other edit
 * (see finance/edit-record.ts), one that repeats every month changes from the
 * given month on, and the months before keep the category they had. So does an
 * imported purchase: its next installments already imported change with it.
 */
export async function bulkReclassifyExpenses(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    input: z.input<typeof expenseCategorySchema>,
) {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    const { items, categoryId } = expenseCategorySchema.parse(input);
    return withSerializableRetry(() =>
        database.$transaction(
            async (tx) => {
                if (categoryId !== null) await requireOwnedCategory(tx, userId, categoryId, 'EXPENSE');
                const expenses = await tx.expense.findMany({
                    where: { id: { in: items.map((item) => item.id) }, userId },
                });
                if (expenses.length !== items.length) throw new NotFoundError('Expense selection not found');

                const whole = await findLaterCharges(tx, userId, expenses);
                for (const expense of expenses) {
                    if (expense.categoryId === categoryId) continue;
                    const from = items.find((item) => item.id === expense.id)!.from;
                    const month = from && repeatsEveryMonth(expense) ? periodStart(from.chargeMonth) : null;
                    if (month && monthIndex(month) > firstChargeMonth(expense)) {
                        const rest = { ...expense, id: undefined, startsOn: month, categoryId };
                        await splitExpense(tx, expense, month, rest);
                    } else {
                        whole.push(expense.id);
                    }
                }
                await tx.expense.updateMany({ where: { id: { in: whole }, userId }, data: { categoryId } });
                return items.length;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}
