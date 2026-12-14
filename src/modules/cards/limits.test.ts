import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calculateCardLimit, configureCardLimit, getCardLimitOverview } from './limits';

const cardFind = vi.fn();
const cardUpdate = vi.fn();
const expenseFind = vi.fn();
const paymentFind = vi.fn();
const db = {
    creditCard: { findFirst: cardFind, update: cardUpdate },
    expense: { findMany: expenseFind },
    invoicePayment: { findMany: paymentFind },
} as unknown as Parameters<typeof configureCardLimit>[0];

describe('card spending limit', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cardFind.mockResolvedValue({ id: 'card-a', creditLimitInCents: BigInt(200000) });
        expenseFind.mockResolvedValue([]);
        paymentFind.mockResolvedValue([]);
    });

    it('tracks estimated amount used and available without treating it as bank balance', () => {
        expect(calculateCardLimit(BigInt(100000), BigInt(70000))).toEqual({
            creditLimitInCents: BigInt(100000),
            estimatedUsedInCents: BigInt(70000),
            estimatedAvailableInCents: BigInt(30000),
            utilizationPercentage: 70,
        });
        expect(calculateCardLimit(BigInt(100000), BigInt(120000)).estimatedAvailableInCents).toBe(BigInt(-20000));
    });

    it('adds up the card’s purchases, imported or registered by hand', () => {
        const result = calculateCardLimit(BigInt(100000), BigInt(0), [
            { amountInCents: BigInt(30000) },
            { amountInCents: BigInt(12000) },
        ]);
        expect(result.estimatedUsedInCents).toBe(BigInt(42000));
    });

    it('subtracts registered card invoice payments from the estimate without negative debt', async () => {
        expenseFind.mockResolvedValue([{ amountInCents: BigInt(90000) }]);
        paymentFind.mockResolvedValue([{ amountInCents: BigInt(40000) }]);
        const result = await getCardLimitOverview(db, 'owner-a', 'card-a');
        expect(result?.estimatedUsedInCents).toBe(BigInt(50000));
        expect(result?.estimatedAvailableInCents).toBe(BigInt(150000));
    });

    it('updates only a card owned by the authenticated user', async () => {
        await configureCardLimit(db, 'owner-a', 'card-a', { creditLimitInCents: '350000' });
        expect(cardUpdate).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            data: { creditLimitInCents: BigInt(350000) },
        });
    });

    it('rejects invalid limits, negative cents, and foreign cards', async () => {
        await expect(
            configureCardLimit(db, 'owner-a', 'card-a', {
                creditLimitInCents: '-100',
            }),
        ).rejects.toThrow();
        cardFind.mockResolvedValue(null);
        await expect(
            configureCardLimit(db, 'owner-a', 'private', {
                creditLimitInCents: '5000',
            }),
        ).rejects.toThrow('Card not found');
        expect(cardUpdate).not.toHaveBeenCalled();
    });

    it('only reads the active credit expenses of the owner’s card', async () => {
        await getCardLimitOverview(db, 'owner-a', 'card-a');
        expect(expenseFind).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    userId: 'owner-a',
                    cardId: 'card-a',
                    paymentMethod: 'CREDIT',
                    archivedAt: null,
                }),
            }),
        );
    });
});
