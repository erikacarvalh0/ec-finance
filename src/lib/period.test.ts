import { describe, expect, it } from 'vitest';
import {
    addMonthsClamped,
    clampedDay,
    isPeriod,
    periodIndex,
    periodKey,
    periodStart,
    shiftPeriod,
    utcDate,
} from './period';

describe('periods and calendar dates', () => {
    it('accepts only YYYY-MM with a real month and a four-digit year', () => {
        expect(['2026-01', '2026-12'].every(isPeriod)).toBe(true);
        for (const value of ['2026-00', '2026-13', '2026-1', '0999-01', '2026-01-01', '', null, undefined, ['2026-01']])
            expect(isPeriod(value)).toBe(false);
    });

    it('goes from a period to its first day and back', () => {
        expect(periodStart('2026-12')).toEqual(utcDate('2026-12-01'));
        expect(periodKey(utcDate('2026-12-31'))).toBe('2026-12');
    });

    it('moves between years', () => {
        expect(shiftPeriod('2026-12', 1)).toBe('2027-01');
        expect(shiftPeriod('2026-01', -1)).toBe('2025-12');
        expect(shiftPeriod('2026-05', -17)).toBe('2024-12');
        expect(periodIndex('2027-01') - periodIndex('2026-11')).toBe(2);
    });

    it('clamps to the last day of shorter months, leap years included', () => {
        expect(clampedDay(utcDate('2026-02-10'), 31)).toEqual(utcDate('2026-02-28'));
        expect(clampedDay(utcDate('2026-02-10'), 5)).toEqual(utcDate('2026-02-05'));
        expect(addMonthsClamped(utcDate('2026-01-31'), 1)).toEqual(utcDate('2026-02-28'));
        expect(addMonthsClamped(utcDate('2028-01-31'), 1)).toEqual(utcDate('2028-02-29'));
        expect(addMonthsClamped(utcDate('2026-01-31'), 2)).toEqual(utcDate('2026-03-31'));
        expect(() => addMonthsClamped(utcDate('2026-01-31'), 0.5)).toThrow();
    });
});
