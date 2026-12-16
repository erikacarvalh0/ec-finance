import { describe, expect, it } from 'vitest';
import { isKnownFixed } from './fixed';

const item = (description: string, amount: number, day: string, type: 'FIXED' | 'VARIABLE') => ({
    description,
    amountInCents: BigInt(amount),
    type,
    date: new Date(day + 'T00:00:00Z'),
    createdAt: new Date(day + 'T00:00:00Z'),
});
const purchase = (description: string, amount: number) => ({ description, amountInCents: BigInt(amount) });

describe('isKnownFixed', () => {
    it('recognizes the purchase by description, even with a new price', () => {
        const history = [item('Netflix.com', 4490, '2026-11-10', 'FIXED')];
        expect(isKnownFixed(purchase(' NETFLIX.COM ', 5990), history)).toBe(true);
        expect(isKnownFixed(purchase('Netflix', 4490), history)).toBe(false);
    });

    it('follows the most recent purchase', () => {
        const marked = item('Netflix', 4490, '2026-11-10', 'FIXED');
        const unmarked = item('Netflix', 4490, '2026-12-10', 'VARIABLE');
        expect(isKnownFixed(purchase('Netflix', 4490), [unmarked, marked])).toBe(false);
    });

    it('tells apart purchases of one store by amount', () => {
        const history = [
            item('Apple.com/bill', 590, '2026-11-10', 'FIXED'),
            item('Apple.com/bill', 3790, '2026-11-20', 'VARIABLE'),
        ];
        expect(isKnownFixed(purchase('Apple.com/bill', 590), history)).toBe(true);
        expect(isKnownFixed(purchase('Apple.com/bill', 3790), history)).toBe(false);
    });

    it('never marks a refund', () => {
        expect(isKnownFixed(purchase('Netflix', -4490), [item('Netflix', 4490, '2026-11-10', 'FIXED')])).toBe(false);
    });
});
