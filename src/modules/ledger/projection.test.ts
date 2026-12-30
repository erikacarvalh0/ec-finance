import { describe, expect, it } from 'vitest';
import { buildLedger, type LedgerExpenseSource, type LedgerInput } from './build';

const d = (value: string) => new Date(value + 'T00:00:00.000Z');
// Closes on the 25th: a purchase on the 10th is in that month's invoice.
const card = { id: 'c1', closingDay: 25, dueDay: 5 };

function imported(id: string, date: string, overrides: Partial<LedgerExpenseSource> = {}): LedgerExpenseSource {
    return {
        id,
        description: 'Netflix',
        amountInCents: BigInt(5000),
        paymentMethod: 'CREDIT',
        type: 'FIXED',
        date: d(date),
        createdAt: d(date),
        installments: 1,
        endsOn: null,
        cardId: 'c1',
        categoryId: null,
        source: 'IMPORTED',
        ...overrides,
    };
}

/** Expense totals from March to June 2026, with April as the current month. */
function totals(expenses: LedgerExpenseSource[], overrides: Partial<LedgerInput> = {}) {
    return buildLedger({
        from: d('2026-03-01'),
        count: 4,
        cards: [card],
        expenses,
        incomes: [],
        expenseAdjustments: [],
        incomeAdjustments: [],
        invoicePayments: [],
        today: '2026-12-10',
        expectFixedFrom: d('2026-04-01'),
        ...overrides,
    }).map((month) => Number(month.expenseTotalInCents));
}

describe('expected imported fixed purchases', () => {
    it('expects the purchase from the current month on, and marks it', () => {
        expect(totals([imported('mar', '2026-03-10')])).toEqual([5000, 5000, 5000, 5000]);
        const [march, april] = buildLedger({
            from: d('2026-03-01'),
            count: 2,
            cards: [card],
            expenses: [imported('mar', '2026-03-10')],
            incomes: [],
            expenseAdjustments: [],
            incomeAdjustments: [],
            invoicePayments: [],
            today: '2026-12-10',
            expectFixedFrom: d('2026-04-01'),
        });
        expect(march.expenses[0].expected).toBeUndefined();
        expect(april.expenses[0]).toMatchObject({ expected: true, status: 'PENDING' });
    });

    it('expects nothing unless asked, nor for variable purchases and refunds', () => {
        expect(totals([imported('mar', '2026-03-10')], { expectFixedFrom: undefined })).toEqual([5000, 0, 0, 0]);
        expect(totals([imported('mar', '2026-03-10', { type: 'VARIABLE' })])).toEqual([5000, 0, 0, 0]);
        expect(totals([imported('mar', '2026-03-10', { amountInCents: BigInt(-5000) })])).toEqual([-5000, 0, 0, 0]);
    });

    it('never fills a past month', () => {
        expect(totals([imported('feb', '2026-02-10')])).toEqual([0, 5000, 5000, 5000]);
    });

    it('gives way to the imported charge, and stops when that one is unmarked', () => {
        expect(totals([imported('mar', '2026-03-10'), imported('apr', '2026-04-10')])).toEqual([
            5000, 5000, 5000, 5000,
        ]);
        expect(totals([imported('mar', '2026-03-10'), imported('apr', '2026-04-10', { type: 'VARIABLE' })])).toEqual([
            5000, 5000, 0, 0,
        ]);
        // Bought for the May invoice already: not counted twice there.
        expect(totals([imported('mar', '2026-03-10'), imported('may', '2026-04-28')])).toEqual([
            5000, 5000, 5000, 5000,
        ]);
    });

    it('uses the newest marked amount', () => {
        expect(
            totals([imported('mar', '2026-03-10'), imported('apr', '2026-04-10', { amountInCents: BigInt(6000) })]),
        ).toEqual([5000, 6000, 6000, 6000]);
    });

    it('keeps the current month as imported, and still expects the next ones', () => {
        const other = imported('other', '2026-04-10', { description: 'Mercado', type: 'VARIABLE' });
        expect(totals([imported('mar', '2026-03-10'), other])).toEqual([5000, 5000, 5000, 5000]);
        expect(totals([imported('mar', '2026-03-10'), { ...other, amountInCents: BigInt(700) }])).toEqual([
            5000, 700, 5000, 5000,
        ]);
    });

    it('stops once the last closed invoice no longer has it', () => {
        const other = imported('other', '2026-03-10', { description: 'Mercado', type: 'VARIABLE' });
        expect(totals([imported('feb', '2026-02-10'), other])).toEqual([5000, 0, 0, 0]);
    });

    it('expects nothing more in an invoice with a payment', () => {
        const invoicePayments = [{ cardId: 'c1', period: '2026-04', amountInCents: BigInt(100) }];
        expect(totals([imported('mar', '2026-03-10')], { invoicePayments })).toEqual([5000, 0, 5000, 5000]);
    });

    it('follows a card whose invoices count in the month they are due, and one without billing days', () => {
        const due = { ...card, paymentMonth: 'DUE' as const };
        expect(totals([imported('feb', '2026-02-10')], { cards: [due] })).toEqual([5000, 5000, 5000, 5000]);
        const plain = { id: 'c1', closingDay: null, dueDay: null };
        expect(totals([imported('mar', '2026-03-10')], { cards: [plain] })).toEqual([5000, 5000, 5000, 5000]);
    });
});
