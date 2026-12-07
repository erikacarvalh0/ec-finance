import { describe, expect, it } from 'vitest';
import { formatDate, formatMonth, formatNumber, formatPercent } from './format';

describe('format', () => {
    it('formats percentages, optionally signed', () => {
        expect(formatPercent(0.125)).toBe('12,5%');
        expect(formatPercent(0.125, { signed: true })).toBe('+12,5%');
        expect(formatPercent(-0.05, { signed: true })).toBe('-5%');
        expect(formatPercent(0, { signed: true })).toBe('0%');
    });

    it('formats calendar dates in UTC', () => {
        expect(formatDate(new Date('2026-12-31T00:00:00Z'))).toBe('31/12/2026');
    });

    it('formats months from a Date or a YYYY-MM period', () => {
        expect(formatMonth('2026-12')).toBe('dezembro de 2026');
        expect(formatMonth(new Date('2026-12-01T00:00:00Z'), 'short')).toBe('dez. de 2026');
    });

    it('formats plain numbers with fixed decimals', () => {
        expect(formatNumber(1234.5, 2)).toBe('1.234,50');
    });
});
