import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { listExpenseTableRecords } from './table-history';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Expense table integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const runId = randomUUID();
afterAll(() => prisma.$disconnect());
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('PostgreSQL expense table for one month', () => {
    let userId = '';

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `expense-table-${runId}@example.test` } })).id;
        const base = { userId, amountInCents: BigInt(1000), paymentMethod: 'PIX' as const };
        await prisma.expense.createMany({
            data: [
                { ...base, description: 'one-off in month', type: 'VARIABLE', date: day('2026-11-10') },
                { ...base, description: 'one-off before', type: 'VARIABLE', date: day('2026-10-31') },
                { ...base, description: 'one-off after', type: 'VARIABLE', date: day('2026-12-01') },
                {
                    ...base,
                    description: 'installments reaching month',
                    type: 'VARIABLE',
                    installments: 3,
                    date: day('2026-09-15'),
                },
                {
                    ...base,
                    description: 'installments over',
                    type: 'VARIABLE',
                    installments: 2,
                    date: day('2026-08-15'),
                },
                { ...base, description: 'fixed active', type: 'FIXED', date: day('2025-01-05') },
                {
                    ...base,
                    description: 'fixed ending in month',
                    type: 'FIXED',
                    date: day('2025-01-05'),
                    endsOn: day('2026-11-20'),
                },
                {
                    ...base,
                    description: 'fixed ended before',
                    type: 'FIXED',
                    date: day('2025-01-05'),
                    endsOn: day('2026-10-20'),
                },
                { ...base, description: 'undated, created in month', type: 'VARIABLE', createdAt: day('2026-11-03') },
                { ...base, description: 'undated, created before', type: 'VARIABLE', createdAt: day('2026-10-03') },
            ],
        });
    });

    afterAll(async () => {
        await prisma.user.delete({ where: { id: userId } });
    });

    it('lists exactly the expenses with an occurrence in the month', async () => {
        const rows = await listExpenseTableRecords(prisma, userId, { month: '2026-11' });
        expect(rows.map((row) => row.entry.description).sort()).toEqual([
            'fixed active',
            'fixed ending in month',
            'installments reaching month',
            'one-off in month',
            'undated, created in month',
        ]);
    });

    it('does not load one-off expenses from long before the month', async () => {
        const fetched: number[] = [];
        const counting = new Proxy(prisma, {
            get(target, property) {
                if (property !== 'expense') return Reflect.get(target, property);
                return {
                    findMany: async (args: Parameters<typeof prisma.expense.findMany>[0]) => {
                        const result = await prisma.expense.findMany(args);
                        fetched.push(result.length);
                        return result;
                    },
                };
            },
        });
        await listExpenseTableRecords(counting, userId, { month: '2026-11' });
        // The ledger query: the 5 listed, "installments over" (plans are narrowed in memory), and what
        // ended or happened in the 3 months before (a card purchase can be due up to two months later):
        // the two October one-offs and "fixed ended before". Nothing older.
        expect(fetched[0]).toBe(9);
    });
});

describe('PostgreSQL expense table for several months', () => {
    let userId = '';
    let streaming = '';

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `expense-period-${runId}@example.test` } })).id;
        streaming = (await prisma.category.create({ data: { userId, name: 'Streaming', type: 'EXPENSE' } })).id;
        const connection = await prisma.bankConnection.create({
            data: { userId, provider: 'test', externalItemId: `period-${runId}` },
        });
        const card = await prisma.creditCard.create({
            data: {
                userId,
                connectionId: connection.id,
                externalAccountId: `period-${runId}`,
                name: 'Card',
                closingDay: 26,
                dueDay: 3,
            },
        });
        const base = { userId, paymentMethod: 'PIX' as const, type: 'VARIABLE' as const };
        const order = { ...base, paymentMethod: 'CREDIT' as const, cardId: card.id, source: 'IMPORTED' as const };
        const netflix = { ...base, description: 'Netflix', amountInCents: BigInt(4000), type: 'FIXED' as const };
        await prisma.expense.create({ data: { ...netflix, categoryId: streaming, date: day('2026-05-10') } });
        const gym = await prisma.expense.create({
            data: { ...netflix, description: 'Academia', date: day('2026-10-05') },
        });
        await prisma.expenseOccurrence.create({
            data: { userId, expenseId: gym.id, dueMonth: day('2026-12-01'), status: 'CANCELED' },
        });
        await prisma.expense.createMany({
            data: [
                {
                    ...base,
                    description: 'Sofá',
                    amountInCents: BigInt(100000),
                    installments: 10,
                    date: day('2026-10-15'),
                },
                {
                    ...order,
                    externalId: randomUUID(),
                    description: 'iFood *Pizza',
                    amountInCents: BigInt(5000),
                    date: day('2023-02-10'),
                },
                // In the invoice after the closing day.
                {
                    ...order,
                    externalId: randomUUID(),
                    description: 'IFOOD Lanche',
                    amountInCents: BigInt(3000),
                    date: day('2026-08-28'),
                },
                {
                    ...order,
                    externalId: randomUUID(),
                    description: 'Estorno iFood',
                    amountInCents: BigInt(-1000),
                    date: day('2026-09-10'),
                },
            ],
        });
    });

    afterAll(async () => {
        await prisma.user.delete({ where: { id: userId } });
    });

    const find = async (month: string, until: string, filters: { search?: string; categoryId?: string } = {}) =>
        (await listExpenseTableRecords(prisma, userId, { month, until, ...filters })).map(
            ({ month, entry }) => `${month} ${entry.effectiveAmountInCents}`,
        );

    it('lists each month of a recurring expense, newest first', async () => {
        expect(await find('2026-06', '2026-08', { categoryId: streaming })).toEqual([
            '2026-08 4000',
            '2026-07 4000',
            '2026-06 4000',
        ]);
        expect(await find('2022-01', '2026-12', { categoryId: streaming })).toHaveLength(8);
    });

    it('finds a store in every invoice, refunds included', async () => {
        expect(await find('2022-01', '2026-12', { search: 'ifood' })).toEqual([
            '2026-09 -1000',
            '2026-09 3000',
            '2023-02 5000',
        ]);
    });

    it('lists the installments of the months seen, and the expected ones of future months', async () => {
        expect(await find('2026-01', '2026-12', { search: 'sofá' })).toHaveLength(3);
        expect(await find('2026-01', '2027-02', { search: 'sofá' })).toHaveLength(5);
    });

    it('keeps a canceled month, without its amount', async () => {
        expect(await find('2026-11', '2026-12', { search: 'academia' })).toEqual(['2026-12 0', '2026-11 4000']);
    });

    it('adds up to the same rows as month by month', async () => {
        const each: string[] = [];
        for (const month of ['2026-09', '2026-10', '2026-11']) each.push(...(await find(month, month)));
        expect((await find('2026-09', '2026-11')).sort()).toEqual(each.sort());
    });
});
