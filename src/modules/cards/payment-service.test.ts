import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteInvoicePayment, recordInvoicePayment } from './payment-service';

// The limits are tested against the database in lib/account-limits.integration.test.ts.
vi.mock('@/lib/account-limits', () => ({ requireRoom: vi.fn() }));

const findCard = vi.fn();
const findExpenses = vi.fn();
const listPayments = vi.fn();
const insertPayment = vi.fn();
const findExisting = vi.fn();
const removePayments = vi.fn();
const db = {
    creditCard: { findFirst: findCard },
    expense: { findMany: findExpenses },
    invoicePayment: {
        findMany: listPayments,
        findUnique: findExisting,
        create: insertPayment,
        deleteMany: removePayments,
    },
} as unknown as Parameters<typeof recordInvoicePayment>[0];

describe('recording manual invoice payments', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        findCard.mockResolvedValue({ id: 'card-a', closingDay: 10, dueDay: 20 });
        findExpenses.mockResolvedValue([
            {
                id: 'charge-a',
                description: 'Groceries',
                amountInCents: BigInt(10000),
                installments: 1,
                date: new Date('2026-11-08T00:00:00.000Z'),
                createdAt: new Date('2026-11-08T00:00:00.000Z'),
                source: 'IMPORTED',
            },
        ]);
        listPayments.mockResolvedValue([]);
        findExisting.mockResolvedValue(null);
        insertPayment.mockResolvedValue({
            id: 'payment-a',
            amountInCents: BigInt(3000),
            paidAt: new Date('2026-11-16T00:00:00.000Z'),
        });
    });

    const input = {
        amountInCents: '3000',
        paidAt: '2026-11-16',
        idempotencyKey: 'payment-request-a',
    };

    it('stores a payment scoped to the authenticated owner and invoice', async () => {
        await recordInvoicePayment(db, 'owner-a', 'card-a', '2026-11', input);

        expect(findCard).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            select: {
                id: true,
                closingDay: true,
                dueDay: true,
                cycleHistory: { select: { untilPeriod: true, closingDay: true, dueDay: true } },
            },
        });
        expect(insertPayment).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'owner-a',
                cardId: 'card-a',
                period: '2026-11',
                idempotencyKey: 'payment-request-a',
                amountInCents: BigInt(3000),
            }),
        });
    });

    it('rejects an overpayment before writing to the database', async () => {
        await expect(
            recordInvoicePayment(db, 'owner-a', 'card-a', '2026-11', {
                ...input,
                amountInCents: '10001',
            }),
        ).rejects.toThrow('Payment exceeds remaining invoice balance');

        expect(insertPayment).not.toHaveBeenCalled();
    });

    it('prevents cross-tenant writes when card ownership fails', async () => {
        findCard.mockResolvedValue(null);

        await expect(recordInvoicePayment(db, 'owner-b', 'card-a', '2026-11', input)).rejects.toThrow('Card not found');

        expect(insertPayment).not.toHaveBeenCalled();
    });

    it('returns the existing payment for an identical idempotency key', async () => {
        findExisting.mockResolvedValue({
            id: 'payment-previous',
            userId: 'owner-a',
            cardId: 'card-a',
            period: '2026-11',
            idempotencyKey: 'payment-request-a',
            amountInCents: BigInt(3000),
            paidAt: new Date('2026-11-16T00:00:00.000Z'),
        });

        const result = await recordInvoicePayment(db, 'owner-a', 'card-a', '2026-11', input);

        expect(result.id).toBe('payment-previous');
        expect(insertPayment).not.toHaveBeenCalled();
    });

    it('rejects a reused idempotency key with a different amount', async () => {
        findExisting.mockResolvedValue({
            id: 'payment-previous',
            userId: 'owner-a',
            cardId: 'card-a',
            period: '2026-11',
            idempotencyKey: 'payment-request-a',
            amountInCents: BigInt(2000),
            paidAt: new Date('2026-11-16T00:00:00.000Z'),
        });

        await expect(recordInvoicePayment(db, 'owner-a', 'card-a', '2026-11', input)).rejects.toThrow(
            'Payment request key already used',
        );

        expect(insertPayment).not.toHaveBeenCalled();
    });

    it.each(['0', '-100', '1.5', 'abc'])('rejects invalid payment cents %s', async (amountInCents) => {
        await expect(
            recordInvoicePayment(db, 'owner-a', 'card-a', '2026-11', {
                ...input,
                amountInCents,
            }),
        ).rejects.toThrow();

        expect(insertPayment).not.toHaveBeenCalled();
    });
});

describe('deleting a manual invoice payment', () => {
    beforeEach(() => vi.clearAllMocks());

    it('deletes only a payment of the owner, card and invoice', async () => {
        removePayments.mockResolvedValue({ count: 1 });
        await deleteInvoicePayment(db, 'owner-a', 'card-a', '2026-11', 'payment-a');
        expect(removePayments).toHaveBeenCalledWith({
            where: { id: 'payment-a', userId: 'owner-a', cardId: 'card-a', period: '2026-11' },
        });
    });

    it('reports a payment of someone else (or of another invoice) as not found', async () => {
        removePayments.mockResolvedValue({ count: 0 });
        await expect(deleteInvoicePayment(db, 'owner-b', 'card-a', '2026-11', 'payment-a')).rejects.toThrow(
            'Payment not found',
        );
    });

    it('rejects an invalid period before touching the database', async () => {
        await expect(deleteInvoicePayment(db, 'owner-a', 'card-a', '2026-13', 'payment-a')).rejects.toThrow(
            'Invalid invoice period',
        );
        expect(removePayments).not.toHaveBeenCalled();
    });
});
