import { describe, expect, it } from 'vitest';
import { currentDate, currentMonth, currentMonthStart } from './local-date';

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

describe('currentMonthStart', () => {
    it('is the first day of the São Paulo month at UTC midnight', () => {
        // 23:30 on 31/12 in São Paulo: UTC is already in January of the next year.
        expect(currentMonthStart(new Date('2027-01-01T02:30:00Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z');
        expect(currentMonthStart(new Date('2027-01-01T03:00:00Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z');
    });
});
