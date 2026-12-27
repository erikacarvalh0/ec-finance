import { describe, expect, it } from 'vitest';
import { getInvoicePeriod, getInvoiceDueDate, buildCardInvoice, getInvoiceClosingDate } from './invoice';

const card = {
    id: 'card-a',
    closingDay: 10,
    dueDay: 20,
};

describe('credit-card invoice calendar', () => {
    it('places purchases on or after the closing day in the next billing cycle', () => {
        const before = getInvoicePeriod(new Date('2026-11-09T00:00:00.000Z'), 10);
        const onClosing = getInvoicePeriod(new Date('2026-11-10T00:00:00.000Z'), 10);
        const after = getInvoicePeriod(new Date('2026-11-11T00:00:00.000Z'), 10);

        expect(before).toBe('2026-11');
        expect(onClosing).toBe('2026-12');
        expect(after).toBe('2026-12');
    });

    it('clamps closing days for February and other shorter months', () => {
        expect(getInvoicePeriod(new Date('2027-02-27T00:00:00.000Z'), 31)).toBe('2027-02');
        expect(getInvoicePeriod(new Date('2027-02-28T00:00:00.000Z'), 31)).toBe('2027-03');
        expect(getInvoicePeriod(new Date('2028-02-28T00:00:00.000Z'), 31)).toBe('2028-02');
        expect(getInvoicePeriod(new Date('2028-02-29T00:00:00.000Z'), 31)).toBe('2028-03');
    });

    it('closes on the last day of a month shorter than the closing day, and refuses an invalid period', () => {
        expect(getInvoiceClosingDate('2026-02', 31)).toEqual(new Date('2026-02-28T00:00:00.000Z'));
        expect(getInvoiceClosingDate('2026-03', 10)).toEqual(new Date('2026-03-10T00:00:00.000Z'));
        expect(() => getInvoiceClosingDate('2026-13', 10)).toThrow('Invalid invoice period');
    });

    it('calculates a due date after the invoice closes', () => {
        expect(getInvoiceDueDate('2026-11', 10, 20).toISOString()).toBe('2026-11-20T00:00:00.000Z');
        expect(getInvoiceDueDate('2026-11', 28, 5).toISOString()).toBe('2026-12-05T00:00:00.000Z');
    });

    const imported = (id: string, date: string, overrides: Record<string, unknown> = {}) => ({
        id,
        description: id,
        amountInCents: BigInt(100),
        installments: 1,
        date: new Date(date + 'T00:00:00.000Z'),
        createdAt: new Date(date + 'T00:00:00.000Z'),
        source: 'IMPORTED' as const,
        ...overrides,
    });

    it('carries the category and its color to the line', () => {
        const { lines } = buildCardInvoice(card, '2026-12', [
            imported('Mercado', '2026-11-11', { category: { name: 'Alimentação', color: '#16C6A2' } }),
            imported('Outra', '2026-11-12'),
        ]);
        expect(lines.map((line) => [line.category, line.categoryColor])).toEqual([
            ['Alimentação', '#16C6A2'],
            [undefined, undefined],
        ]);
    });

    it('groups imported purchases and manual installments without adding whole purchases repeatedly', () => {
        const invoice = buildCardInvoice(card, '2026-12', [
            imported('Spotify', '2026-11-11', { amountInCents: BigInt(2990) }),
            {
                id: 'expense-a',
                description: 'Laptop',
                amountInCents: BigInt(10001),
                installments: 3,
                date: new Date('2026-11-09T00:00:00.000Z'),
                createdAt: new Date('2026-11-09T00:00:00.000Z'),
            },
        ]);

        // Statement order: the laptop was bought first.
        expect(invoice.lines.map((line) => line.amountInCents)).toEqual([BigInt(3334), BigInt(2990)]);
        expect(invoice.lines.map((line) => line.source)).toEqual(['MANUAL', 'IMPORTED']);
        expect(invoice.totalInCents).toBe(BigInt(6324));
        expect(invoice.lines[0].installmentLabel).toBe('2/3');
    });

    it('lists lines by purchase date, then by registration, whatever order the database returns', () => {
        const lines = (expenses: ReturnType<typeof imported>[]) =>
            buildCardInvoice(card, '2026-12', expenses).lines.map((line) => line.expenseId);
        const late = imported('late', '2026-11-20');
        const early = imported('early', '2026-11-12');
        const sameDayFirst = imported('same-day-first', '2026-11-15', { createdAt: new Date('2026-12-01T10:00:00Z') });
        const sameDayLast = imported('same-day-last', '2026-11-15', { createdAt: new Date('2026-12-01T11:00:00Z') });
        const expected = ['early', 'same-day-first', 'same-day-last', 'late'];

        expect(lines([late, sameDayLast, early, sameDayFirst])).toEqual(expected);
        expect(lines([sameDayFirst, early, late, sameDayLast])).toEqual(expected);
    });

    it('marks fixed lines, and charges an imported fixed purchase once', () => {
        const fixed = imported('fixed', '2026-11-15', { type: 'FIXED' });
        const invoice = buildCardInvoice(card, '2026-12', [fixed, imported('loose', '2026-11-15')]);

        expect(invoice.lines.map((line) => [line.expenseId, line.fixed])).toEqual([
            ['fixed', true],
            ['loose', false],
        ]);
        // The next month's charge comes in the next invoice's own import.
        expect(buildCardInvoice(card, '2027-01', [fixed]).lines).toEqual([]);
    });

    it('charges a fixed card expense on every invoice until it ends', () => {
        const streaming = {
            id: 'expense-fixed',
            description: 'Streaming',
            amountInCents: BigInt(5000),
            installments: 1,
            type: 'FIXED' as const,
            endsOn: new Date('2027-01-31T00:00:00.000Z'),
            date: new Date('2026-10-01T00:00:00.000Z'),
            createdAt: new Date('2026-10-01T00:00:00.000Z'),
        };
        const total = (period: string) => buildCardInvoice(card, period, [streaming]).totalInCents;

        expect(['2026-10', '2026-11', '2026-12', '2027-01', '2027-02'].map(total)).toEqual([
            BigInt(5000),
            BigInt(5000),
            BigInt(5000),
            BigInt(5000),
            BigInt(0),
        ]);
    });

    it('rejects unconfigured cards and invalid billing periods', () => {
        expect(() => buildCardInvoice({ ...card, closingDay: null }, '2026-11', [])).toThrow(
            'Card billing cycle is not configured',
        );
        expect(() => buildCardInvoice(card, '2026-13', [])).toThrow();
    });
});
