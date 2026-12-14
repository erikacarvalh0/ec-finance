import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateOwnedExpense, updateOwnedIncome } from './edit-record';

const cardFind = vi.fn();
const expenseFind = vi.fn();
const expenseUpdate = vi.fn();
const expenseSettled = vi.fn();
const incomeFind = vi.fn();
const incomeUpdate = vi.fn();
const incomeSettled = vi.fn();

const tx = {
    creditCard: { findFirst: cardFind },
    expense: { findFirst: expenseFind, update: expenseUpdate },
    income: { findFirst: incomeFind, update: incomeUpdate },
    expenseOccurrence: { count: expenseSettled },
    incomeOccurrence: { count: incomeSettled },
    category: { findFirst: vi.fn(), upsert: vi.fn(async () => ({ id: 'salary-category' })) },
};
const runTransaction = vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx));
const database = { $transaction: runTransaction } as unknown as Parameters<typeof updateOwnedExpense>[0];

describe('editing owned finance records', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cardFind.mockResolvedValue(null);
        expenseFind.mockResolvedValue({ id: 'expense-a', type: 'FIXED', installments: 1 });
        incomeFind.mockResolvedValue({ id: 'income-a', type: 'RECURRING' });
        expenseSettled.mockResolvedValue(0);
        incomeSettled.mockResolvedValue(0);
    });

    it('updates an owned expense using only validated fields', async () => {
        await updateOwnedExpense(database, 'owner-a', 'expense-a', {
            description: 'New internet bill',
            amountInCents: '15500',
            paymentMethod: 'PIX',
            type: 'FIXED',
            date: '2026-11-15',
            installments: 1,
            endsOn: '2027-02-15',
        });

        expect(expenseFind).toHaveBeenCalledWith({
            where: { id: 'expense-a', userId: 'owner-a' },
            select: { id: true, type: true, installments: true, source: true, cardId: true, amountInCents: true },
        });
        expect(expenseUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 'expense-a', userId: 'owner-a' },
                data: expect.objectContaining({
                    description: 'New internet bill',
                    amountInCents: BigInt(15500),
                    endsOn: new Date('2027-02-15T00:00:00.000Z'),
                }),
            }),
        );
    });

    it.each([
        ['a purchase', BigInt(2500), BigInt(3000)],
        ['a refund', BigInt(-2500), BigInt(-3000)],
    ])('edits %s imported from the invoice without moving it off its card', async (_, stored, saved) => {
        expenseFind.mockResolvedValue({
            id: 'expense-a',
            type: 'VARIABLE',
            installments: 1,
            source: 'IMPORTED',
            cardId: 'card-a',
            amountInCents: stored,
        });
        await updateOwnedExpense(database, 'owner-a', 'expense-a', {
            description: 'Mercado',
            amountInCents: '3000',
            type: 'VARIABLE',
            paymentMethod: 'PIX',
            installments: 4,
        });
        const { data } = expenseUpdate.mock.calls[0][0];
        expect(data).toMatchObject({ description: 'Mercado', amountInCents: saved });
        expect(data).not.toHaveProperty('paymentMethod');
        expect(data).not.toHaveProperty('installments');
        expect(data).not.toHaveProperty('cardId');
    });

    it.each([true, false])('validates card ownership before editing (%s)', async (owned) => {
        cardFind.mockResolvedValue(owned ? { id: 'card-a' } : null);
        const result = updateOwnedExpense(database, 'owner-a', 'expense-a', {
            description: 'Purchase',
            amountInCents: '100',
            type: 'VARIABLE',
            paymentMethod: 'CREDIT',
            installments: 1,
            cardId: 'card-a',
        });
        if (owned) {
            await result;
            expect(expenseUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({ cardId: 'card-a' }),
                }),
            );
        } else {
            await expect(result).rejects.toThrow('Card not found');
            expect(expenseUpdate).not.toHaveBeenCalled();
        }
        expect(cardFind).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            select: { id: true },
        });
    });

    it('checks settled occurrences and updates in one serializable transaction', async () => {
        await updateOwnedExpense(database, 'owner-a', 'expense-a', {
            description: 'Internet',
            amountInCents: '100',
            type: 'VARIABLE',
            paymentMethod: 'PIX',
            installments: 1,
        });
        await updateOwnedIncome(database, 'owner-a', 'income-a', {
            type: 'SALARY',
            amountInCents: '25000',
        });

        expect(runTransaction).toHaveBeenCalledTimes(2);
        expect(runTransaction).toHaveBeenNthCalledWith(1, expect.any(Function), { isolationLevel: 'Serializable' });
        expect(runTransaction).toHaveBeenNthCalledWith(2, expect.any(Function), { isolationLevel: 'Serializable' });
        expect(expenseSettled).toHaveBeenCalledTimes(1);
        expect(incomeSettled).toHaveBeenCalledTimes(1);
    });

    it('propagates a failed update', async () => {
        expenseUpdate.mockRejectedValue(new Error('write failed'));

        await expect(
            updateOwnedExpense(database, 'owner-a', 'expense-a', {
                description: 'Internet',
                amountInCents: '100',
                type: 'VARIABLE',
                paymentMethod: 'PIX',
                installments: 1,
            }),
        ).rejects.toThrow('write failed');
    });

    it('prevents cross-tenant edits', async () => {
        expenseFind.mockResolvedValue(null);

        await expect(
            updateOwnedExpense(database, 'owner-a', 'private', {
                description: 'Hidden',
                amountInCents: '100',
                type: 'VARIABLE',
                paymentMethod: 'PIX',
                installments: 1,
            }),
        ).rejects.toThrow('Record not found');

        expect(expenseUpdate).not.toHaveBeenCalled();
    });

    it('prevents changing a source with already settled occurrences', async () => {
        expenseSettled.mockResolvedValue(1);
        await expect(
            updateOwnedExpense(database, 'owner-a', 'expense-a', {
                description: 'Changed',
                amountInCents: '100',
                type: 'VARIABLE',
                paymentMethod: 'PIX',
                installments: 1,
            }),
        ).rejects.toThrow('Settled occurrences prevent editing');
        expect(expenseUpdate).not.toHaveBeenCalled();
    });

    it('allows ending recurring income while preserving its original start date', async () => {
        await updateOwnedIncome(database, 'owner-a', 'income-a', {
            type: 'RECURRING',
            amountInCents: '25000',
            responsible: 'Tenant',
            description: 'Monthly rent',
            date: '2026-11-10',
            endsOn: '2027-01-10',
        });
        expect(incomeUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 'income-a', userId: 'owner-a' },
                data: expect.objectContaining({
                    endsOn: new Date('2027-01-10T00:00:00.000Z'),
                }),
            }),
        );
    });

    it('rejects recurrence end dates before the first date', async () => {
        await expect(
            updateOwnedIncome(database, 'owner-a', 'income-a', {
                type: 'RECURRING',
                amountInCents: '25000',
                responsible: 'Tenant',
                description: 'Rent',
                date: '2026-11-10',
                endsOn: '2026-10-10',
            }),
        ).rejects.toThrow();
        expect(incomeUpdate).not.toHaveBeenCalled();
    });
});
