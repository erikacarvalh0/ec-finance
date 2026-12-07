import { describe, it, expect } from 'vitest';
import { projectPortfolio } from './projection-engine';
import type { ProjectionAssumptions } from './projection-assumptions';
const start = '2026-01-01',
    end = '2027-01-01';
const assumptions: ProjectionAssumptions = {
    initialBalanceInCents: '100000',
    referenceDate: start,
    expectedRate: 0,
    periodicity: 'ANNUAL',
    rateKind: 'FIXED',
    maturityDate: null,
    reinvestmentAnnualRate: null,
    costsAndTaxes: 'GROSS',
    flows: [],
};
describe('portfolio coverage', () => {
    it('does not substitute zero for missing assumptions', () => {
        const result = projectPortfolio(
            [
                { id: 'known', assumptions },
                { id: 'missing', assumptions: null },
            ],
            start,
            [start, end],
        );
        expect(result.included).toEqual(['known']);
        expect(result.excluded).toHaveLength(1);
        expect(result.points[1].projected).toBe(100000);
    });
    it('does not mutate stored assumptions', () => {
        const before = JSON.stringify(assumptions);
        projectPortfolio([{ id: 'known', assumptions }], start, [start, end]);
        expect(JSON.stringify(assumptions)).toBe(before);
    });
});
