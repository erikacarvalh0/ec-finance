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
    it('rejects negative amounts rather than fabricating totals', () => {
        expect(summarizeIndicators([{ amountInCents: BigInt(-1), category }], 'EXPENSE')).toBeNull();
    });
    it('handles empty records', () => expect(summarizeIndicators([], 'INCOME')).toEqual({ total: 0, categories: [] }));
});
