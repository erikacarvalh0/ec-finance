import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { listExpenseTableRecords } from './table-history';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Expense table integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const runId = randomUUID();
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
        await prisma.$disconnect();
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
