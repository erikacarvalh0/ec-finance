import { describe, expect, it } from 'vitest';
import { currentMonth } from './local-date';

describe('currentMonth', () => {
    it('follows São Paulo time, not UTC, at the turn of the month', () => {
        expect(currentMonth(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11');
        expect(currentMonth(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12');
    });
});
