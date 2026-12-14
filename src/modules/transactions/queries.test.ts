import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listRecentCardTransactions } from './queries';

const findMany = vi.fn();
const database = {
    transaction: { findMany },
} as unknown as Parameters<typeof listRecentCardTransactions>[0];

describe('transaction queries', () => {
    beforeEach(() => {
        findMany.mockReset();
        findMany.mockResolvedValue([]);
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
