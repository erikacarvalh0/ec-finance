import { describe, expect, it } from 'vitest';
import { buildCardInvoice } from '@/modules/cards/invoice';
import { buildLedger, type LedgerExpenseSource, type LedgerInput } from './build';

const d = (value: string) => new Date(value + 'T00:00:00.000Z');
const cents = (value: number) => BigInt(value);

function expense(overrides: Partial<LedgerExpenseSource> = {}): LedgerExpenseSource {
    return {
        id: 'e1',
        description: 'Mercado',
        amountInCents: cents(10000),
        paymentMethod: 'PIX',
        type: 'VARIABLE',
        date: d('2026-03-10'),
        createdAt: d('2026-03-10'),
        installments: 1,
        endsOn: null,
        cardId: null,
        categoryId: null,
        source: 'MANUAL',
        ...overrides,
    };
}

function ledger(overrides: Partial<LedgerInput> & Pick<LedgerInput, 'from' | 'count'>) {
    return buildLedger({
        cards: [],
        expenses: [],
        incomes: [],
        expenseAdjustments: [],
        incomeAdjustments: [],
        invoicePayments: [],
        today: '2026-12-10',
        ...overrides,
    });
}

// Closes on the 5th, due on the 15th: a purchase on Mar 10 is in the April invoice, due Apr 15.
const card = { id: 'c1', closingDay: 5, dueDay: 15 };
// Closes on the 25th, due on the 5th of the next month: a purchase on Mar 10 is in the
// March invoice, due Apr 5. Paid when due, that invoice counts in April.
const lateCard = { id: 'c2', closingDay: 25, dueDay: 5, paymentMonth: 'DUE' as const };

describe('buildLedger: incomes', () => {
    it('counts an income as received unless a month is marked pending or not received', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 3,
            incomes: [
                {
                    id: 'i1',
                    description: 'Salário',
                    amountInCents: cents(100000),
                    type: 'RECURRING',
                    date: d('2026-03-05'),
                    createdAt: d('2026-03-05'),
                    endsOn: null,
                    categoryId: null,
                },
            ],
            incomeAdjustments: [
                { sourceId: 'i1', dueMonth: d('2026-04-01'), status: 'PENDING', actualAmountInCents: null },
                { sourceId: 'i1', dueMonth: d('2026-05-01'), status: 'CANCELED', actualAmountInCents: null },
            ],
        });
        expect(months.map((m) => m.incomes[0].status)).toEqual(['SETTLED', 'PENDING', 'CANCELED']);
        expect(months.map((m) => m.incomeTotalInCents)).toEqual([cents(100000), cents(100000), cents(0)]);
    });
});

describe('buildLedger: expenses outside a card', () => {
    it('counts a one-off in its month only', () => {
        const months = ledger({ from: d('2026-02-01'), count: 3, expenses: [expense()] });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(0), cents(10000), cents(0)]);
    });

    it('splits installments across months without losing cents', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 4,
            expenses: [expense({ amountInCents: cents(10001), installments: 3 })],
        });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(3334), cents(3334), cents(3333), cents(0)]);
        expect(months[1].expenses[0]).toMatchObject({ installmentNumber: 2, installmentCount: 3 });
    });

    it('repeats a fixed expense every month until it ends', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 4,
            expenses: [expense({ type: 'FIXED', endsOn: d('2026-05-20') })],
        });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(10000), cents(10000), cents(10000), cents(0)]);
        expect(months[2].expenses[0].dueDate).toEqual(d('2026-05-10'));
    });

    it('uses the settled amount and drops a cancelled occurrence', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 2,
            expenses: [expense({ type: 'FIXED' })],
            expenseAdjustments: [
                { sourceId: 'e1', dueMonth: d('2026-03-01'), status: 'SETTLED', actualAmountInCents: cents(9000) },
                { sourceId: 'e1', dueMonth: d('2026-04-01'), status: 'CANCELED', actualAmountInCents: null },
            ],
        });
        expect(months[0]).toMatchObject({ expenseTotalInCents: cents(9000), settledExpenseInCents: cents(9000) });
        expect(months[1]).toMatchObject({ expenseTotalInCents: cents(0) });
        expect(months[1].expenses[0].status).toBe('CANCELED');
    });
});

describe('buildLedger: card purchases count when their invoice is due', () => {
    it('moves a purchase to the month its invoice is due', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 2,
            cards: [card],
            expenses: [expense({ paymentMethod: 'CREDIT', cardId: 'c1' })],
        });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(0), cents(10000)]);
        expect(months[1].expenses[0]).toMatchObject({
            dueDate: d('2026-04-15'),
            invoice: { cardId: 'c1', period: '2026-04', purchasedOn: d('2026-03-10') },
        });
    });

    it('handles an invoice due the month after it closes', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 2,
            cards: [lateCard],
            expenses: [expense({ paymentMethod: 'CREDIT', cardId: 'c2' })],
        });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(0), cents(10000)]);
        expect(months[1].expenses[0].dueDate).toEqual(d('2026-04-05'));
    });

    it('counts an invoice in the month it closes by default, keeping its due date', () => {
        // Closes on the 26th, due on the 3rd, paid with that month's salary.
        const months = ledger({
            from: d('2026-11-01'),
            count: 2,
            cards: [{ id: 'c4', closingDay: 26, dueDay: 3 }],
            expenses: [
                expense({ id: 'before', paymentMethod: 'CREDIT', cardId: 'c4', date: d('2026-11-10') }),
                // On the closing day: next invoice.
                expense({ id: 'closing', paymentMethod: 'CREDIT', cardId: 'c4', date: d('2026-11-26') }),
            ],
            invoicePayments: [{ cardId: 'c4', period: '2026-11', amountInCents: cents(10000) }],
        });
        expect(months.map((m) => m.expenses.map((e) => e.sourceId))).toEqual([['before'], ['closing']]);
        expect(months[0].expenses[0]).toMatchObject({
            dueDate: d('2026-12-03'),
            status: 'SETTLED',
            invoice: { cardId: 'c4', period: '2026-11' },
        });
        expect(months[1].expenses[0]).toMatchObject({ dueDate: d('2027-01-03'), status: 'PENDING' });
    });

    it('counts every installment of a purchase in the month its invoice closes', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 3,
            cards: [{ ...lateCard, paymentMonth: 'CLOSING' as const }],
            expenses: [
                expense({ paymentMethod: 'CREDIT', cardId: 'c2', amountInCents: cents(30000), installments: 3 }),
            ],
        });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(10000), cents(10000), cents(10000)]);
        expect(months.map((m) => m.expenses[0].dueDate)).toEqual([d('2026-04-05'), d('2026-05-05'), d('2026-06-05')]);
    });

    it('puts each installment and each fixed repetition in the following invoices', () => {
        const months = ledger({
            from: d('2026-04-01'),
            count: 4,
            cards: [card],
            expenses: [
                expense({
                    id: 'tv',
                    paymentMethod: 'CREDIT',
                    cardId: 'c1',
                    amountInCents: cents(30000),
                    installments: 3,
                }),
                expense({
                    id: 'stream',
                    paymentMethod: 'CREDIT',
                    cardId: 'c1',
                    amountInCents: cents(5000),
                    type: 'FIXED',
                }),
            ],
        });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([
            cents(15000),
            cents(15000),
            cents(15000),
            cents(5000),
        ]);
    });

    it('matches the invoice the card page shows', () => {
        const sources = [
            expense({ id: 'tv', paymentMethod: 'CREDIT', cardId: 'c1', amountInCents: cents(30001), installments: 3 }),
            expense({ id: 'stream', paymentMethod: 'CREDIT', cardId: 'c1', amountInCents: cents(5000), type: 'FIXED' }),
        ];
        const purchase = expense({
            id: 't1',
            description: 'Farmácia',
            amountInCents: cents(2500),
            paymentMethod: 'CREDIT',
            cardId: 'c1',
            date: d('2026-04-02'),
            createdAt: d('2026-04-02'),
            source: 'IMPORTED',
        });
        const may = ledger({
            from: d('2026-05-01'),
            count: 1,
            cards: [card],
            expenses: [...sources, purchase],
        })[0];
        const invoice = buildCardInvoice(card, '2026-05', [...sources, purchase]);
        expect(may.expenseTotalInCents).toBe(invoice.totalInCents);
        expect(may.expenses.every((item) => item.dueDate.getTime() === invoice.dueDate.getTime())).toBe(true);
    });

    it('charges an imported fixed purchase once: the next one comes with the next invoice', () => {
        const netflix = expense({
            paymentMethod: 'CREDIT',
            cardId: 'c1',
            type: 'FIXED',
            source: 'IMPORTED',
            categoryId: 'streaming',
        });
        const months = ledger({ from: d('2026-04-01'), count: 2, cards: [card], expenses: [netflix] });
        expect(months.map((m) => m.expenseTotalInCents)).toEqual([cents(10000), cents(0)]);
        expect(months[0].expenses[0]).toMatchObject({ source: 'IMPORTED', fixed: true, categoryId: 'streaming' });
    });

    it('settles card purchases only once their invoice is paid in full', () => {
        const input = {
            from: d('2026-04-01'),
            count: 1,
            cards: [card],
            expenses: [expense({ paymentMethod: 'CREDIT', cardId: 'c1' })],
        };
        const partial = ledger({
            ...input,
            invoicePayments: [{ cardId: 'c1', period: '2026-04', amountInCents: cents(4000) }],
        });
        expect(partial[0].expenses[0].status).toBe('PENDING');
        const full = ledger({
            ...input,
            invoicePayments: [
                { cardId: 'c1', period: '2026-04', amountInCents: cents(4000) },
                { cardId: 'c1', period: '2026-04', amountInCents: cents(6000) },
            ],
        });
        expect(full[0]).toMatchObject({ settledExpenseInCents: cents(10000), pendingExpenseInCents: cents(0) });
    });

    it('treats a card without a billing cycle like any other payment', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 1,
            cards: [{ id: 'c3', closingDay: null, dueDay: null }],
            expenses: [expense({ paymentMethod: 'CREDIT', cardId: 'c3' })],
        });
        expect(months[0].expenses[0]).toMatchObject({ invoice: null, occurrenceMonth: '2026-03' });
    });
});

describe('buildLedger: incomes and balance', () => {
    it('repeats a salary, applies its occurrences and nets the month', () => {
        const months = ledger({
            from: d('2026-03-01'),
            count: 2,
            expenses: [expense()],
            incomes: [
                {
                    id: 'i1',
                    description: null,
                    amountInCents: cents(500000),
                    type: 'RECURRING',
                    date: d('2026-01-05'),
                    createdAt: d('2026-01-05'),
                    endsOn: null,
                    categoryId: null,
                },
            ],
            incomeAdjustments: [
                { sourceId: 'i1', dueMonth: d('2026-04-01'), status: 'SETTLED', actualAmountInCents: cents(510000) },
            ],
        });
        expect(months[0]).toMatchObject({ incomeTotalInCents: cents(500000), balanceInCents: cents(490000) });
        expect(months[1]).toMatchObject({ settledIncomeInCents: cents(510000), balanceInCents: cents(510000) });
        // Without a record of its own, an income counts as received.
        expect(months[0]).toMatchObject({ settledIncomeInCents: cents(500000), pendingIncomeInCents: cents(0) });
        expect(months[0].incomes[0]).toMatchObject({ description: 'Entrada', dueDate: d('2026-03-05') });
    });

    it('rejects an invalid window', () => {
        expect(() => ledger({ from: d('2026-03-01'), count: 0 })).toThrow();
        expect(() => ledger({ from: d('2026-03-01'), count: 37 })).toThrow();
    });
});

describe('buildLedger: automatic debits', () => {
    const luz = (overrides: Partial<LedgerExpenseSource> = {}) =>
        expense({ type: 'FIXED', paymentMethod: 'AUTOMATIC_DEBIT', ...overrides });
    const statuses = (today: string, overrides: Partial<LedgerInput> = {}) =>
        ledger({ from: d('2026-03-01'), count: 3, today, expenses: [luz()], ...overrides }).map(
            (month) => month.expenses[0].status,
        );

    it('are paid from the due date on, earlier months included', () => {
        expect(statuses('2026-04-09')).toEqual(['SETTLED', 'PENDING', 'PENDING']);
        expect(statuses('2026-04-10')).toEqual(['SETTLED', 'SETTLED', 'PENDING']);
    });

    it('keep the status marked by hand', () => {
        const mark = (month: string, status: 'PENDING' | 'SETTLED' | 'CANCELED') => ({
            sourceId: 'e1',
            dueMonth: d(month),
            status,
            actualAmountInCents: null,
        });
        const expenseAdjustments = [
            mark('2026-03-01', 'PENDING'),
            mark('2026-04-01', 'CANCELED'),
            mark('2026-05-01', 'SETTLED'),
        ];
        expect(statuses('2026-04-30', { expenseAdjustments })).toEqual(['PENDING', 'CANCELED', 'SETTLED']);
    });

    it('count in the settled total, installments included', () => {
        const [march, april] = ledger({
            from: d('2026-03-01'),
            count: 2,
            today: '2026-03-31',
            expenses: [luz({ type: 'VARIABLE', installments: 2 })],
        });
        expect([march.settledExpenseInCents, march.pendingExpenseInCents]).toEqual([cents(5000), cents(0)]);
        expect([april.settledExpenseInCents, april.pendingExpenseInCents]).toEqual([cents(0), cents(5000)]);
    });

    it.each(['PIX', 'DEBIT', 'OTHER'] as const)('%s expenses still wait to be marked', (paymentMethod) => {
        expect(statuses('2026-12-31', { expenses: [luz({ paymentMethod })] })).toEqual(Array(3).fill('PENDING'));
    });
});
