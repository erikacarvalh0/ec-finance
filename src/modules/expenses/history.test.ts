import { describe, expect, it } from 'vitest';
import { parseExpenseHistoryFilters } from './history';

describe('expense history filters', () => {
    it('validates payment methods and expense types', () => {
        expect(
            parseExpenseHistoryFilters({
                type: 'FIXED',
                paymentMethod: 'PIX',
                search: '  groceries ',
            }),
        ).toEqual({
            type: 'FIXED',
            paymentMethod: 'PIX',
            search: 'groceries',
            cursor: undefined,
            archived: undefined,
        });
        expect(() =>
            parseExpenseHistoryFilters({
                paymentMethod: 'UNKNOWN',
            } as unknown as Parameters<typeof parseExpenseHistoryFilters>[0]),
        ).toThrow();
    });

    it.each(['', '   '])('drops a blank cursor %j', (cursor) => {
        expect(parseExpenseHistoryFilters({ cursor }).cursor).toBeUndefined();
    });

    it('keeps the month, category and status when given', () => {
        expect(parseExpenseHistoryFilters({ month: '2026-11', categoryId: 'food', status: 'SETTLED' })).toMatchObject({
            month: '2026-11',
            categoryId: 'food',
            status: 'SETTLED',
        });
        expect(() => parseExpenseHistoryFilters({ month: '2026-13' })).toThrow();
    });
});
