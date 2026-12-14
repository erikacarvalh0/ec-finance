import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureCardCycle, createManualCard, getUserCardInvoice, linkManualCardExpense } from './service';

const connectionUpsert = vi.fn();
const cardCreate = vi.fn();
const cardFind = vi.fn();
const cardUpdate = vi.fn();
const transactionFind = vi.fn();
const expenseFind = vi.fn();
const expenseUpdate = vi.fn();
const transactionList = vi.fn();
const expenseList = vi.fn();

const transactionCount = vi.fn();
const expenseCount = vi.fn();
const cycleCreate = vi.fn();

const tables = {
    creditCard: { findFirst: cardFind, update: cardUpdate, create: cardCreate },
    bankConnection: { upsert: connectionUpsert },
    transaction: { findFirst: transactionFind, findMany: transactionList, count: transactionCount },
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
        transactionList.mockResolvedValue([]);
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

    it('changes the days of a card with purchases only from an invoice on, keeping the old days before it', async () => {
        cardFind.mockResolvedValue({ id: 'card-a', closingDay: 10, dueDay: 20, cycleHistory: [] });
        transactionCount.mockResolvedValue(3);
        expenseCount.mockResolvedValue(0);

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
        transactionCount.mockResolvedValue(0);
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

    it('reads only transactions and expenses owned by the session user and card', async () => {
        await getUserCardInvoice(database, 'owner-a', 'card-a', '2026-11');

        expect(transactionList).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ userId: 'owner-a', cardId: 'card-a' }),
            }),
        );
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

    it('allows an explicit link only for an expense and transaction on the same owned card', async () => {
        expenseFind.mockResolvedValue({
            id: 'expense-a',
            paymentMethod: 'CREDIT',
            cardId: 'card-a',
            linkedTransactionId: null,
            installments: 1,
        });
        transactionFind.mockResolvedValue({ id: 'import-a', cardId: 'card-a' });

        await linkManualCardExpense(database, 'owner-a', 'expense-a', 'import-a');

        expect(expenseUpdate).toHaveBeenCalledWith({
            where: { id: 'expense-a', userId: 'owner-a' },
            data: { linkedTransactionId: 'import-a' },
        });
    });

    it('rejects links across cards or across users', async () => {
        expenseFind.mockResolvedValue({
            id: 'expense-a',
            paymentMethod: 'CREDIT',
            cardId: 'card-a',
            linkedTransactionId: null,
        });
        transactionFind.mockResolvedValue({ id: 'import-b', cardId: 'card-b' });

        await expect(linkManualCardExpense(database, 'owner-a', 'expense-a', 'import-b')).rejects.toThrow(
            'Card mismatch',
        );
        expect(expenseUpdate).not.toHaveBeenCalled();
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

    it('rejects linking a whole installment schedule to one imported charge', async () => {
        expenseFind.mockResolvedValue({
            id: 'expense-a',
            paymentMethod: 'CREDIT',
            cardId: 'card-a',
            linkedTransactionId: null,
            installments: 3,
        });
        transactionFind.mockResolvedValue({ id: 'import-a', cardId: 'card-a' });

        await expect(linkManualCardExpense(database, 'owner-a', 'expense-a', 'import-a')).rejects.toThrow(
            'Card mismatch',
        );

        expect(expenseUpdate).not.toHaveBeenCalled();
    });
});
