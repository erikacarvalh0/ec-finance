import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { getDashboardCardPurchases } from './dashboard-previews';

describe('getDashboardCardPurchases', () => {
    it('combines manual and imported purchases by card ID', async () => {
        const transaction = {
            findMany: vi
                .fn()
                .mockResolvedValue([{ cardId: 'card-1', card: { name: 'Nubank' }, amountInCents: BigInt(1000) }]),
        };
        const expense = {
            findMany: vi.fn().mockResolvedValue([
                { cardId: 'card-1', card: { name: 'Nubank' }, amountInCents: BigInt(2000) },
                { cardId: 'card-2', card: { name: 'Nubank' }, amountInCents: BigInt(500) },
            ]),
        };
        const database = { transaction, expense } as unknown as Pick<PrismaClient, 'transaction' | 'expense'>;

        const result = await getDashboardCardPurchases(database, 'user-1', new Date('2026-11-01T00:00:00Z'));

        expect(result.total).toBe(BigInt(3500));
        expect(result.count).toBe(3);
        expect(result.cardCount).toBe(2);
        expect(result.rows[0].total).toBe(BigInt(3000));
        expect(expense.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    userId: 'user-1',
                    paymentMethod: 'CREDIT',
                    linkedTransactionId: null,
                    cardId: { not: null },
                }),
            }),
        );
    });
});
