import { describe, expect, it, vi } from 'vitest';
import { importCardTransactions } from './import';

// The limits are tested against the database in lib/account-limits.integration.test.ts.
vi.mock('@/lib/account-limits', () => ({ requireRoom: vi.fn() }));

const input = [
    {
        providerTransactionId: 'p-1',
        description: 'Groceries',
        amountInCents: '2500',
        occurredAt: '2026-11-15T12:00:00.000Z',
    },
];

function database(existing: { externalId: string; cardId: string }[] = []) {
    const findCard = vi.fn().mockResolvedValue({ id: 'card-1' });
    // First the identifiers already imported, then the card's history.
    const findMany = vi.fn().mockResolvedValueOnce(existing).mockResolvedValue([]);
    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    const transaction = vi.fn(async (callback) =>
        callback({
            creditCard: { findFirst: findCard },
            expense: { findMany, createMany },
            category: { findMany: vi.fn().mockResolvedValue([]) },
        }),
    );
    return {
        db: { $transaction: transaction } as unknown as Parameters<typeof importCardTransactions>[0],
        findCard,
        findMany,
        createMany,
        transaction,
    };
}

describe('atomic card import', () => {
    it('writes only owner-scoped new purchases, as imported expenses, in one transaction', async () => {
        const mock = database();
        const result = await importCardTransactions(mock.db, 'owner-1', 'card-1', input);
        expect(result).toEqual({ importedCount: 1, duplicateCount: 0 });
        expect(mock.transaction).toHaveBeenCalledOnce();
        expect(mock.createMany).toHaveBeenCalledWith({
            data: [
                {
                    userId: 'owner-1',
                    cardId: 'card-1',
                    source: 'IMPORTED',
                    externalId: 'p-1',
                    description: 'Groceries',
                    amountInCents: BigInt(2500),
                    paymentMethod: 'CREDIT',
                    type: 'VARIABLE',
                    installments: 1,
                    categoryId: null,
                    date: new Date('2026-11-15T12:00:00.000Z'),
                    createdAt: new Date('2026-11-15T12:00:00.000Z'),
                },
            ],
            skipDuplicates: true,
        });
    });

    it('skips exact duplicate provider IDs without writing', async () => {
        const mock = database([{ externalId: 'p-1', cardId: 'card-1' }]);
        const result = await importCardTransactions(mock.db, 'owner-1', 'card-1', input);
        expect(result).toEqual({ importedCount: 0, duplicateCount: 1 });
        expect(mock.createMany).not.toHaveBeenCalled();
    });

    it('aborts the transaction when one batch has two different rows with the same identifier', async () => {
        const mock = database();
        await expect(
            importCardTransactions(mock.db, 'owner-1', 'card-1', [input[0], { ...input[0], amountInCents: '9999' }]),
        ).rejects.toThrow('Conflicting imported transactions');
        expect(mock.createMany).not.toHaveBeenCalled();
    });

    it('rejects another user card before querying transactions', async () => {
        const mock = database();
        mock.findCard.mockResolvedValue(null);
        await expect(importCardTransactions(mock.db, 'owner-1', 'card-1', input)).rejects.toThrow(
            'Credit card not found',
        );
        expect(mock.findMany).not.toHaveBeenCalled();
    });

    it('rejects invalid input before starting a transaction', async () => {
        const mock = database();
        await expect(
            importCardTransactions(mock.db, 'owner-1', 'card-1', [
                {
                    ...input[0],
                    amountInCents: '0',
                },
            ]),
        ).rejects.toThrow();
        expect(mock.transaction).not.toHaveBeenCalled();
    });
});
