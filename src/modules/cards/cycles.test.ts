import { describe, expect, it } from 'vitest';
import { cycleForPeriod, invoicePeriodFor } from './cycles';
import { buildCardInvoice } from './invoice';
import { buildLedger } from '@/modules/ledger/build';

const day = (value: string) => new Date(`${value}T12:00:00Z`);

describe('card billing cycles over time', () => {
    // Closed on the 25th until the January 2027 invoice; on the 5th from February on.
    const earlier = {
        closingDay: 5,
        dueDay: 15,
        cycleHistory: [{ untilPeriod: '2027-01', closingDay: 25, dueDay: 5 }],
    };
    // Closed on the 5th until January; on the 25th from February on.
    const later = { closingDay: 25, dueDay: 5, cycleHistory: [{ untilPeriod: '2027-01', closingDay: 5, dueDay: 15 }] };

    it('uses each invoice its own days', () => {
        expect(cycleForPeriod(earlier, '2026-12')).toEqual({ closingDay: 25, dueDay: 5 });
        expect(cycleForPeriod(earlier, '2027-01')).toEqual({ closingDay: 25, dueDay: 5 });
        expect(cycleForPeriod(earlier, '2027-02')).toEqual({ closingDay: 5, dueDay: 15 });
        expect(cycleForPeriod({ closingDay: 10, dueDay: 20 }, '2020-01')).toEqual({ closingDay: 10, dueDay: 20 });
    });

    it('keeps purchases before the change where they were', () => {
        expect(invoicePeriodFor(earlier, day('2026-12-26'))).toBe('2027-01');
        expect(invoicePeriodFor(earlier, day('2027-01-24'))).toBe('2027-01');
        expect(invoicePeriodFor(later, day('2027-01-04'))).toBe('2027-01');
        expect(invoicePeriodFor(later, day('2026-12-20'))).toBe('2027-01');
    });

    it('starts the new cycle right after the old one closed: a short first invoice when it closes earlier', () => {
        // Jan 25 – Feb 4 is the February invoice: a purchase on the closing day starts the next one.
        expect(invoicePeriodFor(earlier, day('2027-01-25'))).toBe('2027-02');
        expect(invoicePeriodFor(earlier, day('2027-02-04'))).toBe('2027-02');
        expect(invoicePeriodFor(earlier, day('2027-02-05'))).toBe('2027-03');
    });

    it('and a long first invoice when it closes later, never reopening the closed one', () => {
        // Jan 5 – Feb 24 is the February invoice: Jan 10 is after January closed on the 5th.
        expect(invoicePeriodFor(later, day('2027-01-10'))).toBe('2027-02');
        expect(invoicePeriodFor(later, day('2027-02-24'))).toBe('2027-02');
        expect(invoicePeriodFor(later, day('2027-02-25'))).toBe('2027-03');
    });

    it('handles several changes', () => {
        const card = {
            closingDay: 15,
            dueDay: 25,
            cycleHistory: [
                { untilPeriod: '2027-03', closingDay: 5, dueDay: 15 },
                { untilPeriod: '2026-12', closingDay: 25, dueDay: 5 },
            ],
        };
        expect(invoicePeriodFor(card, day('2026-12-20'))).toBe('2026-12');
        expect(invoicePeriodFor(card, day('2027-01-03'))).toBe('2027-01');
        expect(invoicePeriodFor(card, day('2027-03-10'))).toBe('2027-04');
        expect(cycleForPeriod(card, '2027-02')).toEqual({ closingDay: 5, dueDay: 15 });
    });

    it('builds an invoice from before the change with the old days and due date', () => {
        const purchase = (id: string, date: string) => ({
            id,
            description: id,
            amountInCents: BigInt(1000),
            installments: 1,
            date: day(date),
            createdAt: day(date),
            source: 'IMPORTED' as const,
        });
        const card = { id: 'card', ...earlier };
        const purchases = [purchase('a', '2027-01-20'), purchase('b', '2027-01-28'), purchase('c', '2027-02-04')];

        const january = buildCardInvoice(card, '2027-01', purchases);
        expect(january.lines.map((line) => line.expenseId)).toEqual(['a']);
        expect(january.closingDay).toBe(25);
        expect(january.dueDate.toISOString().slice(0, 10)).toBe('2027-02-05');

        const february = buildCardInvoice(card, '2027-02', purchases);
        expect(february.lines.map((line) => line.expenseId)).toEqual(['b', 'c']);
        expect(february.closingDay).toBe(5);
        expect(february.dueDate.toISOString().slice(0, 10)).toBe('2027-02-15');
    });

    it('puts a purchase in the month its invoice is due, with that invoice cycle', () => {
        const card = {
            id: 'card',
            closingDay: 5,
            dueDay: 15,
            paymentMonth: 'DUE' as const,
            cycleHistory: [{ untilPeriod: '2027-01', closingDay: 25, dueDay: 5 }],
        };
        const expense = (id: string, date: string) => ({
            id,
            description: id,
            amountInCents: BigInt(9000),
            installments: 1,
            type: 'VARIABLE' as const,
            paymentMethod: 'CREDIT' as const,
            date: day(date),
            createdAt: day(date),
            cardId: 'card',
            categoryId: null,
            source: 'MANUAL' as const,
        });
        // January invoice (old days) is due on Feb 5; February's (new days) on Feb 15.
        const months = buildLedger({
            from: day('2027-02-01'),
            count: 2,
            cards: [card],
            expenses: [expense('january', '2027-01-20'), expense('february', '2027-01-28')],
            incomes: [],
            expenseAdjustments: [],
            incomeAdjustments: [],
            invoicePayments: [],
            today: '2026-12-10',
        });
        expect(months[0].expenses.map((entry) => [entry.sourceId, entry.dueDate.toISOString().slice(0, 10)])).toEqual([
            ['january', '2027-02-05'],
            ['february', '2027-02-15'],
        ]);
        expect(months[1].expenses).toEqual([]);
    });

    it('puts a purchase in the month its invoice closes, with that invoice cycle', () => {
        const card = {
            id: 'card',
            closingDay: 5,
            dueDay: 15,
            cycleHistory: [{ untilPeriod: '2027-01', closingDay: 25, dueDay: 5 }],
        };
        const expense = (id: string, date: string) => ({
            id,
            description: id,
            amountInCents: BigInt(9000),
            installments: 1,
            type: 'VARIABLE' as const,
            paymentMethod: 'CREDIT' as const,
            date: day(date),
            createdAt: day(date),
            cardId: 'card',
            categoryId: null,
            source: 'MANUAL' as const,
        });
        // January invoice (old days) closes on Jan 25; February's (new days) on Feb 5.
        const months = buildLedger({
            from: day('2027-01-01'),
            count: 2,
            cards: [card],
            expenses: [expense('january', '2027-01-20'), expense('february', '2027-01-28')],
            incomes: [],
            expenseAdjustments: [],
            incomeAdjustments: [],
            invoicePayments: [],
            today: '2026-12-10',
        });
        expect(
            months.map((month) =>
                month.expenses.map((entry) => [entry.sourceId, entry.dueDate.toISOString().slice(0, 10)]),
            ),
        ).toEqual([[['january', '2027-02-05']], [['february', '2027-02-15']]]);
    });
});
