import { describe, expect, it } from 'vitest';
import { currentDate, currentMonth } from './local-date';

describe('currentMonth', () => {
    it('follows São Paulo time, not UTC, at the turn of the month', () => {
        expect(currentMonth(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11');
        expect(currentMonth(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12');
    });

    it('gives today in São Paulo, even when UTC is already on the next day', () => {
        expect(currentDate(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11-30');
        expect(currentDate(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12-01');
    });
});
