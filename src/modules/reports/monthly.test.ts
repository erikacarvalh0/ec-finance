import { describe, expect, it } from 'vitest';
import { fakeLedgerDatabase } from '@/modules/ledger/testing';
import { getUserMonthlyCashflowReport } from './monthly';

const d = (value: string) => new Date(value + 'T00:00:00.000Z');

describe('monthly cashflow report', () => {
    it('reports the ledger totals of each month', async () => {
        const database = fakeLedgerDatabase({
            income: [
                {
                    id: 'i1',
                    description: null,
                    amountInCents: BigInt(20000),
                    type: 'SALARY',
                    date: d('2026-10-05'),
                    createdAt: d('2026-10-05'),
                    endsOn: null,
                    categoryId: null,
                },
            ],
            expense: [
                {
                    id: 'e1',
                    description: 'Aluguel',
                    amountInCents: BigInt(6500),
                    paymentMethod: 'PIX',
                    type: 'FIXED',
                    date: d('2026-10-10'),
                    createdAt: d('2026-10-10'),
                    installments: 1,
                    endsOn: null,
                    cardId: null,
                    categoryId: 'home',
                    linkedTransactionId: null,
                },
            ],
        });
        const report = await getUserMonthlyCashflowReport(database, 'owner-a', d('2026-11-01'), 2);
        expect(report).toEqual([
            {
                period: '2026-11',
                incomeInCents: BigInt(20000),
                expenseInCents: BigInt(6500),
                netInCents: BigInt(13500),
            },
            {
                period: '2026-12',
                incomeInCents: BigInt(20000),
                expenseInCents: BigInt(6500),
                netInCents: BigInt(13500),
            },
        ]);
        for (const model of [database.income, database.expense, database.transaction]) {
            expect(model.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ where: expect.objectContaining({ userId: 'owner-a' }) }),
            );
        }
    });

    it('leaves incomes out when filtered by category', async () => {
        const database = fakeLedgerDatabase({
            income: [
                {
                    id: 'i1',
                    description: null,
                    amountInCents: BigInt(20000),
                    type: 'OTHER',
                    date: d('2026-11-05'),
                    createdAt: d('2026-11-05'),
                    endsOn: null,
                    categoryId: null,
                },
            ],
        });
        const [month] = await getUserMonthlyCashflowReport(database, 'owner-a', d('2026-11-01'), 1, 'uncategorized');
        expect(month.incomeInCents).toBe(BigInt(0));
    });

    it('rejects anonymous users and excessive ranges before querying', async () => {
        const database = fakeLedgerDatabase();
        await expect(getUserMonthlyCashflowReport(database, ' ', d('2026-11-01'), 6)).rejects.toThrow();
        await expect(getUserMonthlyCashflowReport(database, 'owner-a', d('2026-11-01'), 37)).rejects.toThrow();
        expect(database.expense.findMany).not.toHaveBeenCalled();
    });
});
