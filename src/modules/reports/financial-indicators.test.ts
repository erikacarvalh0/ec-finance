import { describe, expect, it } from 'vitest';
import { summarizeIndicators } from './financial-indicators';
describe('financial indicators', () => {
    const category = { id: 'a', name: 'Moradia', color: '#008B88', type: 'EXPENSE' as const };
    it('aggregates stable IDs and preserves uncategorized difference', () => {
        expect(
            summarizeIndicators(
                [
                    { amountInCents: BigInt(200000), category },
                    { amountInCents: BigInt(120000), category },
                    { amountInCents: BigInt(25000), category: null },
                ],
                'EXPENSE',
            ),
        ).toEqual({ total: 345000, categories: [{ id: 'a', name: 'Moradia', color: '#008B88', cents: 320000 }] });
    });
    it('takes refunds off their category and the total', () => {
        const store = { ...category, id: 'b', name: 'Compras' };
        const refunded = { ...category, id: 'c', name: 'Lazer' };
        const entry = (cents: number, of: typeof category | null) => ({ amountInCents: BigInt(cents), category: of });
        const result = summarizeIndicators(
            [
                entry(10000, category),
                entry(-3000, category),
                // Bought last month, refunded in this one.
                entry(-2000, store),
                entry(500, refunded),
                entry(-500, refunded),
                entry(-100, null),
            ],
            'EXPENSE',
        );
        expect(result?.total).toBe(4900);
        expect(result?.categories.map((row) => [row.name, row.cents])).toEqual([
            ['Moradia', 7000],
            ['Compras', -2000],
        ]);
    });
    it('handles empty records', () => expect(summarizeIndicators([], 'INCOME')).toEqual({ total: 0, categories: [] }));
});
