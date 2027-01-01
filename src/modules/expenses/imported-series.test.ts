import { describe, expect, it, vi } from 'vitest';
import { findLaterCharges, laterCharges, previousCategory, type ImportedCharge } from './imported-series';

const charge = (description: string, date: string, more: Partial<ImportedCharge> = {}) => ({
    id: `${description} ${date}`,
    cardId: 'card',
    description,
    amountInCents: BigInt(9990),
    type: 'VARIABLE' as const,
    date: new Date(date),
    categoryId: null as string | null,
    ...more,
});
const later = (from: ImportedCharge, others: ReturnType<typeof charge>[]) =>
    laterCharges(from, others).map(({ id }) => id);

const september = charge('Sunglass - Parcela 6/10', '2026-09-12');

describe('laterCharges', () => {
    it('finds the next installments, some cents or one month apart', () => {
        const next = [
            charge('Sunglass - Parcela 7/10', '2026-10-12'),
            charge('Sunglass - Parcela 8/10', '2026-10-31', { amountInCents: BigInt(9994) }),
        ];
        expect(later(september, [charge('Sunglass - Parcela 5/10', '2026-08-12'), september, ...next])).toEqual(
            next.map(({ id }) => id),
        );
    });

    it.each([
        ['another amount', charge('Sunglass - Parcela 7/10', '2026-10-12', { amountInCents: BigInt(5000) })],
        ['another number of installments', charge('Sunglass - Parcela 7/12', '2026-10-12')],
        ['another store', charge('Outra - Parcela 7/10', '2026-10-12')],
        ['another card', charge('Sunglass - Parcela 7/10', '2026-10-12', { cardId: 'other' })],
        ['months that do not follow', charge('Sunglass - Parcela 7/10', '2027-03-12')],
        ['a purchase with no installments', charge('Sunglass', '2026-10-12')],
    ])('leaves out %s', (_case, other) => expect(later(september, [other])).toEqual([]));

    it('tells the same purchase made in two months in a row apart', () => {
        const own = charge('Sunglass - Parcela 7/10', '2026-10-12');
        expect(later(september, [charge('Sunglass - Parcela 7/10', '2026-11-12'), own])).toEqual([own.id]);
    });

    it('follows installments printed without how many there are', () => {
        const next = charge('Seguro - Parcela 5', '2026-10-10');
        expect(later(charge('Seguro - Parcela 4', '2026-09-10'), [next])).toEqual([next.id]);
    });

    it('follows a subscription, even when its price changes', () => {
        const fixed = { type: 'FIXED' as const };
        const from = charge('Netflix', '2026-09-05', fixed);
        const next = charge('Netflix', '2026-10-05', { ...fixed, amountInCents: BigInt(12000) });
        expect(later(from, [charge('Netflix', '2026-08-05', fixed), from, next])).toEqual([next.id]);
        // Two of the same store: only the amount tells them apart.
        const second = charge('Netflix', '2026-09-20', { ...fixed, amountInCents: BigInt(12000) });
        expect(later(from, [from, second, next])).toEqual([]);
    });

    it('finds nothing after a one-off purchase', () => {
        expect(later(charge('Mercado', '2026-09-05'), [charge('Mercado', '2026-10-05')])).toEqual([]);
    });
});

it('takes the category of the closest installment before, if it has one', () => {
    const others = [
        charge('Sunglass - Parcela 4/10', '2026-07-12', { categoryId: 'old' } as never),
        charge('Sunglass - Parcela 5/10', '2026-08-12', { categoryId: 'leisure' } as never),
        charge('Sunglass - Parcela 7/10', '2026-10-12', { categoryId: 'later' } as never),
    ];
    expect(previousCategory(september, others)).toBe('leisure');
    expect(previousCategory(september, others.slice(2))).toBeNull();
    expect(previousCategory(charge('Mercado', '2026-09-05'), others)).toBeNull();
});

it('looks only for the later charges of imported purchases', async () => {
    const saved = (item: ReturnType<typeof charge>, source: 'IMPORTED' | 'MANUAL') => ({
        ...item,
        source,
        // Older imports have no date of their own.
        date: null,
        createdAt: item.date,
    });
    const next = charge('Sunglass - Parcela 7/10', '2026-10-12');
    const findMany = vi.fn().mockResolvedValue([saved(next, 'IMPORTED')]);
    const database = { expense: { findMany } } as never;
    expect(await findLaterCharges(database, 'owner', [saved(september, 'MANUAL')])).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
    expect(await findLaterCharges(database, 'owner', [saved(september, 'IMPORTED')])).toEqual([next.id]);
    expect(findMany.mock.calls[0][0].where).toMatchObject({ userId: 'owner', cardId: { in: ['card'] } });
});
