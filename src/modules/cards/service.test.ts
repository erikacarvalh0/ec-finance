import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureCardCycle, createManualCard, getUserCardInvoice } from './service';

// The limits are tested against the database in lib/account-limits.integration.test.ts.
vi.mock('@/lib/account-limits', () => ({ requireRoom: vi.fn() }));

const connectionUpsert = vi.fn();
const cardCreate = vi.fn();
const cardFind = vi.fn();
const cardUpdate = vi.fn();
const expenseFind = vi.fn();
const expenseUpdate = vi.fn();
const expenseList = vi.fn();

const expenseCount = vi.fn();
const cycleCreate = vi.fn();

const tables = {
    creditCard: { findFirst: cardFind, update: cardUpdate, create: cardCreate },
    bankConnection: { upsert: connectionUpsert },
    expense: { findFirst: expenseFind, update: expenseUpdate, findMany: expenseList, count: expenseCount },
    creditCardCycle: { create: cycleCreate },
};
const database = {
    ...tables,
    $transaction: (run: (tx: typeof tables) => unknown) => run(tables),
} as unknown as Parameters<typeof configureCardCycle>[0] & Parameters<typeof getUserCardInvoice>[0];

describe('card ownership and invoice data', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cardFind.mockResolvedValue({ id: 'card-a', closingDay: 10, dueDay: 20 });
        expenseList.mockResolvedValue([]);
    });

    it('configures closing and due days only on an owned card', async () => {
        await configureCardCycle(database, 'owner-a', 'card-a', {
            closingDay: 10,
            dueDay: 20,
        });

        expect(cardUpdate).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            data: { closingDay: 10, dueDay: 20 },
        });
    });

    it('saves which month pays the invoices, and refuses any other value', async () => {
        await configureCardCycle(database, 'owner-a', 'card-a', { closingDay: 10, dueDay: 20, paymentMonth: 'DUE' });
        expect(cardUpdate).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            data: { closingDay: 10, dueDay: 20, paymentMonth: 'DUE' },
        });
        await expect(
            configureCardCycle(database, 'owner-a', 'card-a', {
                closingDay: 10,
                dueDay: 20,
                paymentMonth: 'PAYDAY' as 'DUE',
            }),
        ).rejects.toThrow();
    });

    it('changes the days of a card with purchases only from an invoice on, keeping the old days before it', async () => {
        cardFind.mockResolvedValue({ id: 'card-a', closingDay: 10, dueDay: 20, cycleHistory: [] });
        expenseCount.mockResolvedValue(3);

        await expect(configureCardCycle(database, 'owner-a', 'card-a', { closingDay: 3, dueDay: 12 })).rejects.toThrow(
            'Informe a partir de qual fatura',
        );
        expect(cardUpdate).not.toHaveBeenCalled();

        await configureCardCycle(database, 'owner-a', 'card-a', {
            closingDay: 3,
            dueDay: 12,
            effectiveFrom: '2027-01',
        });
        expect(cycleCreate).toHaveBeenCalledWith({
            data: { userId: 'owner-a', cardId: 'card-a', untilPeriod: '2026-12', closingDay: 10, dueDay: 20 },
        });
        expect(cardUpdate).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            data: { closingDay: 3, dueDay: 12 },
        });
    });

    it('refuses a change that starts before the last one', async () => {
        cardFind.mockResolvedValue({
            id: 'card-a',
            closingDay: 3,
            dueDay: 12,
            cycleHistory: [{ untilPeriod: '2026-12' }],
        });
        expenseCount.mockResolvedValue(1);
        await expect(
            configureCardCycle(database, 'owner-a', 'card-a', { closingDay: 8, dueDay: 15, effectiveFrom: '2026-12' }),
        ).rejects.toThrow('As datas já mudaram depois da fatura de dezembro de 2026');
        expect(cycleCreate).not.toHaveBeenCalled();
    });

    it('rejects invalid calendar days and foreign cards', async () => {
        await expect(
            configureCardCycle(database, 'owner-a', 'card-a', {
                closingDay: 0,
                dueDay: 20,
            }),
        ).rejects.toThrow();

        cardFind.mockResolvedValue(null);

        await expect(
            configureCardCycle(database, 'owner-a', 'card-b', {
                closingDay: 10,
                dueDay: 20,
            }),
        ).rejects.toThrow('Card not found');

        expect(cardUpdate).not.toHaveBeenCalled();
    });

    it('reads only the expenses of the session user and card', async () => {
        await getUserCardInvoice(database, 'owner-a', 'card-a', '2026-11');

        expect(expenseList).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    userId: 'owner-a',
                    cardId: 'card-a',
                    paymentMethod: 'CREDIT',
                }),
            }),
        );
    });

    it('creates a manually configured card without requiring bank access', async () => {
        connectionUpsert.mockResolvedValue({ id: 'connection-a' });

        await createManualCard(database, 'owner-a', {
            name: 'My card',
            closingDay: 10,
            dueDay: 20,
        });

        expect(connectionUpsert).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    userId_provider_externalItemId: {
                        userId: 'owner-a',
                        provider: 'MANUAL',
                        externalItemId: 'manual:owner-a',
                    },
                },
            }),
        );
        expect(cardCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'owner-a',
                connectionId: 'connection-a',
                name: 'My card',
                closingDay: 10,
                dueDay: 20,
            }),
        });
    });
});
