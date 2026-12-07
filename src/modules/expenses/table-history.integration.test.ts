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
        expect(rows.map((row) => row.description).sort()).toEqual([
            'fixed active',
            'fixed ending in month',
            'installments reaching month',
            'one-off in month',
            'undated, created in month',
        ]);
    });

    it('does not load one-off expenses from earlier months', async () => {
        let fetched = 0;
        const counting = {
            expense: {
                findMany: async (args: Parameters<typeof prisma.expense.findMany>[0]) => {
                    const result = await prisma.expense.findMany(args);
                    fetched = result.length;
                    return result;
                },
            },
        } as unknown as Pick<PrismaClient, 'expense'>;
        await listExpenseTableRecords(counting, userId, { month: '2026-11' });
        // The 5 listed plus "installments over", whose plan ended in October:
        // installment plans are only narrowed by the in-memory schedule.
        expect(fetched).toBe(6);
    });
});
