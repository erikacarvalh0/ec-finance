import { describe, expect, it } from 'vitest';
import { findRecurring } from './fixed';

type Saved = Parameters<typeof findRecurring>[1][number];
const buy = (date: string, over: Partial<Saved> = {}): Saved => ({
    id: date,
    description: 'Netflix.com',
    amountInCents: BigInt(4490),
    categoryId: 'streaming',
    type: 'VARIABLE',
    fixedByUser: false,
    ...over,
    date: new Date(date + 'T12:00:00Z'),
});
const isRecurring = (purchase: Saved, history: Saved[]) => findRecurring([purchase], history).indexes.has(0);
const history = [buy('2026-10-10'), buy('2026-11-11')];

describe('findRecurring', () => {
    it('recognizes the third monthly charge with the same name, amount and category', () => {
        expect(isRecurring(buy('2026-12-10', { description: ' NETFLIX.com ' }), history)).toBe(true);
        expect(isRecurring(buy('2026-12-10'), history.slice(1))).toBe(false);
    });

    it('needs the same amount, name and category', () => {
        expect(isRecurring(buy('2026-12-10', { amountInCents: BigInt(4491) }), history)).toBe(false);
        expect(isRecurring(buy('2026-12-10', { description: 'Spotify' }), history)).toBe(false);
        expect(isRecurring(buy('2026-12-10', { categoryId: 'food' }), history)).toBe(false);
    });

    it('accepts older charges still without a category', () => {
        const uncategorized = history.map((item) => ({ ...item, categoryId: null }));
        expect(isRecurring(buy('2026-12-10'), uncategorized)).toBe(true);
    });

    it('ignores installments, refunds, skipped months and stores used several times a month', () => {
        const all = (over: Partial<Saved>) =>
            isRecurring(buy('2026-12-10', over), [buy('2026-10-10', over), buy('2026-11-11', over)]);
        expect(all({ description: 'Loja - Parcela 3/10' })).toBe(false);
        expect(all({ amountInCents: BigInt(-4490) })).toBe(false);
        expect(isRecurring(buy('2026-12-10'), [buy('2026-08-10'), buy('2026-10-10')])).toBe(false);
        const rides = ['2026-10-10', '2026-10-20', '2026-11-03', '2026-11-11', '2026-11-25'].map((day) => buy(day));
        expect(isRecurring(buy('2026-12-10'), rides)).toBe(false);
    });

    it('respects a mark the user took off, whatever was imported since', () => {
        const unmarked = [buy('2026-09-10'), buy('2026-10-10', { fixedByUser: true }), buy('2026-11-11')];
        expect(isRecurring(buy('2026-12-10'), unmarked)).toBe(false);
        expect(isRecurring(buy('2026-12-10', { amountInCents: BigInt(5000) }), unmarked)).toBe(false);
    });

    it('counts charges of one file, and marks the later ones when an older invoice comes last', () => {
        const three = [buy('2026-10-10'), buy('2026-11-11'), buy('2026-12-10')];
        expect([...findRecurring(three, []).indexes]).toEqual([0, 1, 2]);
        expect(findRecurring([three[0]], three.slice(1))).toEqual({
            indexes: new Set([0]),
            laterIds: ['2026-11-11', '2026-12-10'],
        });
    });
});
