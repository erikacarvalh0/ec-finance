import { describe, expect, it } from 'vitest';
import { invoicePeriodFor } from './cycles';
import { lastPurchaseDay } from './payment-notices';

describe('lastPurchaseDay', () => {
    it.each([1, 3, 15, 28, 31])('falls in the invoice for closing day %i', (closingDay) => {
        for (const period of ['2026-01', '2026-02', '2026-11', '2028-02']) {
            expect(invoicePeriodFor({ closingDay, dueDay: 10 }, lastPurchaseDay(period, closingDay))).toBe(period);
        }
    });
});
