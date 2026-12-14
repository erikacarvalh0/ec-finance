import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createExpense, createIncome, addInvestmentSnapshot } from './service';

const categoryFind = vi.fn();
const categoryUpsert = vi.fn();
const expenseCreate = vi.fn();
const cardFind = vi.fn();
const incomeCreate = vi.fn();
const investmentFind = vi.fn();
const snapshotCreate = vi.fn();

const database = {
    category: { findFirst: categoryFind, upsert: categoryUpsert },
    expense: { create: expenseCreate },
    creditCard: { findFirst: cardFind },
    income: { create: incomeCreate },
    investment: { findFirst: investmentFind },
    investmentSnapshot: { create: snapshotCreate },
} as unknown as Parameters<typeof createExpense>[0];

describe('finance records ownership', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cardFind.mockResolvedValue({ id: 'card-a' });
    });

    it('persists an expense under the authenticated owner', async () => {
        await createExpense(database, 'owner-a', {
            description: 'Groceries',
            amountInCents: '1090',
            paymentMethod: 'PIX',
            type: 'VARIABLE',
        });

        expect(expenseCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'owner-a',
                amountInCents: BigInt(1090),
                installments: 1,
                date: null,
            }),
        });
    });

    it('saves the end date of a new monthly fixed expense', async () => {
        await createExpense(database, 'owner-a', {
            description: 'Academia',
            amountInCents: '9900',
            paymentMethod: 'PIX',
            type: 'FIXED',
            date: '2026-12-08',
            endsOn: '2027-06-30',
        });

        expect(expenseCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({ endsOn: new Date('2027-06-30T00:00:00.000Z') }),
        });
    });

    it.each([
        ['a variable expense', { type: 'VARIABLE', installments: 1, endsOn: '2027-06-30' }],
        ['an installment purchase', { type: 'FIXED', installments: 3, endsOn: '2027-06-30' }],
        ['an end before the start', { type: 'FIXED', installments: 1, endsOn: '2026-11-30' }],
    ] as const)('rejects an end date on %s', async (_label, fields) => {
        await expect(
            createExpense(database, 'owner-a', {
                description: 'Academia',
                amountInCents: '9900',
                paymentMethod: 'PIX',
                date: '2026-12-08',
                ...fields,
            }),
        ).rejects.toThrow();
        expect(expenseCreate).not.toHaveBeenCalled();
    });

    it('validates category owner and income type before saving', async () => {
        categoryFind.mockResolvedValue({ id: 'income-cat' });
        await createIncome(database, 'owner-a', { type: 'OTHER', amountInCents: '100', categoryId: 'income-cat' });
        expect(categoryFind).toHaveBeenCalledWith({
            where: { id: 'income-cat', userId: 'owner-a', type: 'INCOME' },
            select: { id: true },
        });
        expect(incomeCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ categoryId: 'income-cat' }) });
        categoryFind.mockResolvedValue(null);
        await expect(
            createIncome(database, 'owner-a', { type: 'OTHER', amountInCents: '100', categoryId: 'foreign' }),
        ).rejects.toThrow('Category not found');
    });

    it('assigns the owned salary category regardless of supplied category', async () => {
        categoryUpsert.mockResolvedValue({ id: 'salary-cat' });
        await createIncome(database, 'owner-a', {
            type: 'SALARY',
            amountInCents: '100',
            categoryId: 'foreign',
            description: 'Salary',
            date: '2026-11-01',
        });
        expect(categoryUpsert).toHaveBeenCalledWith({
            where: { userId_type_name: { userId: 'owner-a', type: 'INCOME', name: 'Salário' } },
            create: { userId: 'owner-a', type: 'INCOME', name: 'Salário' },
            update: {},
            select: { id: true },
        });
        expect(incomeCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'owner-a',
                categoryId: 'salary-cat',
                description: 'Salary',
                date: new Date('2026-11-01T00:00:00Z'),
            }),
        });
    });

    it('persists recurring income fields', async () => {
        await createIncome(database, 'owner-a', {
            amountInCents: '125000',
            type: 'RECURRING',
            responsible: 'Tenant',
            description: 'Rent',
            date: '2026-11-15',
        });

        expect(incomeCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'owner-a',
                type: 'RECURRING',
                responsible: 'Tenant',
                description: 'Rent',
            }),
        });
    });

    it('rejects snapshots for investments belonging to another user', async () => {
        investmentFind.mockResolvedValue(null);

        await expect(
            addInvestmentSnapshot(database, 'owner-a', 'investment-b', {
                amountInCents: '15000',
                recordedAt: '2026-11-15',
            }),
        ).rejects.toThrow('Investment not found');

        expect(snapshotCreate).not.toHaveBeenCalled();
        expect(investmentFind).toHaveBeenCalledWith({
            where: { id: 'investment-b', userId: 'owner-a' },
            select: { id: true },
        });
    });

    it('allows repeated investment valuations for the same owner', async () => {
        investmentFind.mockResolvedValue({ id: 'investment-a' });

        await addInvestmentSnapshot(database, 'owner-a', 'investment-a', {
            amountInCents: '15800',
            recordedAt: '2026-11-15',
        });

        expect(snapshotCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({
                investmentId: 'investment-a',
                userId: 'owner-a',
                amountInCents: BigInt(15800),
            }),
        });
    });
    it('only associates a credit expense with a card owned by the session user', async () => {
        await createExpense(database, 'owner-a', {
            description: 'Laptop',
            amountInCents: '120000',
            paymentMethod: 'CREDIT',
            type: 'VARIABLE',
            cardId: 'card-a',
        });

        expect(cardFind).toHaveBeenCalledWith({
            where: { id: 'card-a', userId: 'owner-a' },
            select: { id: true },
        });
        expect(expenseCreate).toHaveBeenCalledWith({
            data: expect.objectContaining({ userId: 'owner-a', cardId: 'card-a' }),
        });
    });

    it('rejects associating an expense with another user card', async () => {
        cardFind.mockResolvedValue(null);

        await expect(
            createExpense(database, 'owner-a', {
                description: 'Laptop',
                amountInCents: '120000',
                paymentMethod: 'CREDIT',
                type: 'VARIABLE',
                cardId: 'card-b',
            }),
        ).rejects.toThrow('Card not found');

        expect(expenseCreate).not.toHaveBeenCalled();
    });

    it('rejects assigning a card to non-credit purchases', async () => {
        await expect(
            createExpense(database, 'owner-a', {
                description: 'Taxi',
                amountInCents: '2000',
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                cardId: 'card-a',
            }),
        ).rejects.toThrow();

        expect(expenseCreate).not.toHaveBeenCalled();
    });
});
