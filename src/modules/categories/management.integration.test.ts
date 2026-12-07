import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { getCategoryUsage, manageCategory } from './management';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Dedicated integration database required');
}
const prisma = new PrismaClient();
const users: string[] = [];
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
});

async function seed() {
    const user = await prisma.user.create({ data: { email: randomUUID() + '@example.test' } });
    users.push(user.id);
    const userId = user.id;
    const category = (name: string, type: 'EXPENSE' | 'INCOME' = 'EXPENSE') =>
        prisma.category.create({ data: { userId, name: `${name} (teste)`, type } });
    const [lazer, mercado, salario] = await Promise.all([
        category('Lazer'),
        category('Mercado'),
        category('Salário', 'INCOME'),
    ]);
    const connection = await prisma.bankConnection.create({
        data: { userId, provider: 'test', externalItemId: randomUUID() },
    });
    const card = await prisma.creditCard.create({
        data: { userId, connectionId: connection.id, externalAccountId: randomUUID(), name: 'Cartão' },
    });
    await prisma.expense.create({
        data: {
            userId,
            description: 'Cinema',
            amountInCents: BigInt(4500),
            paymentMethod: 'PIX',
            type: 'VARIABLE',
            date: new Date('2026-11-20'),
            categoryId: lazer.id,
        },
    });
    await prisma.transaction.create({
        data: {
            userId,
            cardId: card.id,
            providerTransactionId: randomUUID(),
            description: 'Show',
            amountInCents: BigInt(12000),
            occurredAt: new Date('2026-12-01T12:00:00Z'),
            categoryId: lazer.id,
        },
    });
    const budget = (categoryId: string, period: string, limit: number) =>
        prisma.categoryBudget.create({ data: { userId, categoryId, period, limitInCents: BigInt(limit) } });
    await budget(lazer.id, '2026-11', 30000);
    await budget(lazer.id, '2026-12', 30000);
    await budget(mercado.id, '2026-12', 80000);
    return { userId, lazer, mercado, salario };
}

describe('deleting a category in use', () => {
    it('lists what uses it, newest first', async () => {
        const { userId, lazer } = await seed();
        const usage = await getCategoryUsage(prisma, userId, lazer.id);
        expect(usage.counts).toEqual({ expenses: 1, incomes: 0, transactions: 1, budgets: 2 });
        expect(usage.records.map((r) => [r.kind, r.description, r.date])).toEqual([
            ['transaction', 'Show', '2026-12-01'],
            ['expense', 'Cinema', '2026-11-20'],
        ]);
    });

    it('still refuses a plain delete', async () => {
        const { userId, lazer } = await seed();
        await expect(manageCategory(prisma, userId, { action: 'delete', id: lazer.id })).rejects.toThrow(
            'Categoria em uso',
        );
    });

    it('moves the records to another category and deletes it in one transaction', async () => {
        const { userId, lazer, mercado } = await seed();
        const categories = await manageCategory(prisma, userId, { action: 'delete', id: lazer.id, moveTo: mercado.id });
        expect(categories.map((c) => c.name)).not.toContain('Lazer (teste)');
        expect(await prisma.expense.count({ where: { userId, categoryId: mercado.id } })).toBe(1);
        expect(await prisma.transaction.count({ where: { userId, categoryId: mercado.id } })).toBe(1);
        // November moves; December keeps Mercado's own budget.
        const budgets = await prisma.categoryBudget.findMany({
            where: { userId },
            orderBy: { period: 'asc' },
            select: { categoryId: true, period: true, limitInCents: true },
        });
        expect(budgets).toEqual([
            { categoryId: mercado.id, period: '2026-11', limitInCents: BigInt(30000) },
            { categoryId: mercado.id, period: '2026-12', limitInCents: BigInt(80000) },
        ]);
    });

    it('refuses a target of another type and changes nothing', async () => {
        const { userId, lazer, salario } = await seed();
        await expect(
            manageCategory(prisma, userId, { action: 'delete', id: lazer.id, moveTo: salario.id }),
        ).rejects.toThrow('mesmo tipo');
        expect(await prisma.expense.count({ where: { userId, categoryId: lazer.id } })).toBe(1);
    });

    it("refuses another user's category as the target", async () => {
        const mine = await seed();
        const theirs = await seed();
        await expect(
            manageCategory(prisma, mine.userId, { action: 'delete', id: mine.lazer.id, moveTo: theirs.mercado.id }),
        ).rejects.toThrow('mesmo tipo');
        await expect(getCategoryUsage(prisma, mine.userId, theirs.lazer.id)).rejects.toThrow('não encontrada');
    });
});

describe('concurrent category writes', () => {
    it('lets different users create categories at the same moment', async () => {
        const owners = await Promise.all(
            Array.from({ length: 8 }, () => prisma.user.create({ data: { email: randomUUID() + '@example.test' } })),
        );
        users.push(...owners.map((u) => u.id));
        const results = await Promise.allSettled(
            owners.map((u) =>
                manageCategory(prisma, u.id, {
                    action: 'create',
                    type: 'EXPENSE',
                    category: { name: 'Pets', color: '#FF7043', icon: 'heart' },
                }),
            ),
        );
        expect(results.filter((r) => r.status === 'rejected')).toEqual([]);
        expect(await prisma.category.count({ where: { userId: { in: owners.map((u) => u.id) }, name: 'Pets' } })).toBe(
            8,
        );
    });
});
