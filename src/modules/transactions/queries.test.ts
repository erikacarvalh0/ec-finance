import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listMonthCardTransactions, listRecentCardTransactions } from './queries';

const findMany = vi.fn();
const database = {
    transaction: { findMany },
} as unknown as Parameters<typeof listMonthCardTransactions>[0];

describe('transaction queries', () => {
    beforeEach(() => {
        findMany.mockReset();
        findMany.mockResolvedValue([]);
    });

    it('lists the 25 latest transactions of a UTC month for the owner', async () => {
        await listMonthCardTransactions(database, 'owner-a', 2026, 12);

        expect(findMany).toHaveBeenCalledWith({
            where: {
                userId: 'owner-a',
                occurredAt: {
                    gte: new Date('2026-12-01T00:00:00.000Z'),
                    lt: new Date('2027-01-01T00:00:00.000Z'),
                },
            },
            orderBy: { occurredAt: 'desc' },
            take: 25,
            select: {
                id: true,
                description: true,
                amountInCents: true,
                isFixed: true,
                occurredAt: true,
            },
        });
    });

    it('lists the 100 most recent transactions for linking', async () => {
        await listRecentCardTransactions(database, 'owner-a');

        expect(findMany).toHaveBeenCalledWith({
            where: { userId: 'owner-a' },
            select: { id: true, cardId: true, description: true, amountInCents: true },
            orderBy: { occurredAt: 'desc' },
            take: 100,
        });
    });

    it('requires an authenticated owner', async () => {
        await expect(listRecentCardTransactions(database, ' ')).rejects.toThrow('Authenticated user ID is required');
        expect(findMany).not.toHaveBeenCalled();
    });
});
