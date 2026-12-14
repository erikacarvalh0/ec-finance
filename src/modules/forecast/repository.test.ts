import { describe, expect, it } from 'vitest';
import { fakeLedgerDatabase } from '@/modules/ledger/testing';
import { getUserCashflowForecast } from './repository';

describe('forecast repository', () => {
    const start = new Date('2026-11-15T00:00:00.000Z');

    it('projects the owner’s ledger, settled occurrences included', async () => {
        const database = fakeLedgerDatabase({
            expense: [
                {
                    id: 'expense-a',
                    description: 'Phone',
                    amountInCents: BigInt(10000),
                    date: start,
                    createdAt: start,
                    installments: 2,
                    type: 'VARIABLE',
                    paymentMethod: 'PIX',
                    endsOn: null,
                    cardId: null,
                    categoryId: null,
                    linkedTransactionId: null,
                },
            ],
            expenseOccurrence: [
                {
                    expenseId: 'expense-a',
                    dueMonth: new Date('2026-12-01T00:00:00.000Z'),
                    status: 'SETTLED',
                    actualAmountInCents: BigInt(4500),
                },
            ],
        });

        const result = await getUserCashflowForecast(database, 'owner-a', start, 2);

        expect(database.expense.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: expect.objectContaining({ userId: 'owner-a' }) }),
        );
        expect(result.map((month) => month.expenseTotalInCents)).toEqual([BigInt(5000), BigInt(4500)]);
        expect(result[1].settledExpenseInCents).toBe(BigInt(4500));
    });

    it('rejects unauthenticated requests and invalid windows before querying', async () => {
        const database = fakeLedgerDatabase();
        await expect(getUserCashflowForecast(database, ' ', start, 6)).rejects.toThrow();
        await expect(getUserCashflowForecast(database, 'owner-a', start, 25)).rejects.toThrow(
            'Invalid forecast window',
        );
        expect(database.expense.findMany).not.toHaveBeenCalled();
    });
});
