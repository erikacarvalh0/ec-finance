import { describe, expect, it } from 'vitest';
import { parseDashboardMonth } from './overview';

const now = new Date('2026-11-30T12:00:00.000Z');

describe('parseDashboardMonth', () => {
    it('uses a valid requested month', () => {
        expect(parseDashboardMonth('2025-02', now)).toEqual({ year: 2025, month: 2, period: '2025-02' });
    });

    it.each([undefined, '', '2025-13', '0999-01', '2025-1', ['2025-02']])(
        'falls back to the current UTC month for %j',
        (requested) => {
            expect(parseDashboardMonth(requested, now)).toEqual({ year: 2026, month: 11, period: '2026-11' });
        },
    );
});
