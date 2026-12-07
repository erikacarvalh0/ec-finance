import { describe, it, expect } from 'vitest';
import { annualToMonthly, projectInvestment, projectPortfolio } from './projection-engine';
import type { ProjectionAssumptions } from './projection-assumptions';
const start = '2026-01-01',
    end = '2027-01-01';
const base: ProjectionAssumptions = {
    initialBalanceInCents: '100000',
    referenceDate: start,
    expectedRate: 12,
    periodicity: 'ANNUAL',
    rateKind: 'FIXED',
    maturityDate: null,
    reinvestmentAnnualRate: null,
    costsAndTaxes: 'GROSS',
    flows: [],
};
describe('projection engine', () => {
    it('converts effective annual rates equivalently', () =>
        expect((1 + annualToMonthly(12)) ** 12).toBeCloseTo(1.12, 12));
    it('compounds annual returns and permits losses', () => {
        expect(projectInvestment(base, start, [end])).toMatchObject({ points: [{ projected: 112000, gain: 12000 }] });
        expect(projectInvestment({ ...base, expectedRate: -10 }, start, [end])).toMatchObject({
            points: [{ projected: 90000, gain: -10000 }],
        });
    });
    it('does not count deposits or withdrawals as gain', () => {
        expect(
            projectInvestment(
                {
                    ...base,
                    expectedRate: 0,
                    flows: [
                        { date: '2026-06-01', type: 'DEPOSIT', amountInCents: '20000' },
                        { date: '2026-08-01', type: 'WITHDRAWAL', amountInCents: '5000' },
                    ],
                },
                start,
                [end],
            ),
        ).toMatchObject({
            points: [{ projected: 115000, baseline: 115000, deposits: 20000, withdrawals: 5000, gain: 0 }],
        });
    });
    it('requires reinvestment beyond maturity', () => {
        const a = { ...base, maturityDate: '2026-07-01' };
        expect(projectInvestment(a, start, [end])).toHaveProperty('reason');
        expect(projectInvestment({ ...a, reinvestmentAnnualRate: 0 }, start, [end])).toMatchObject({
            points: [{ projected: 105781 }],
        });
    });
    it('uses explicit index assumption', () =>
        expect(
            projectInvestment(
                { ...base, rateKind: 'INDEXED', expectedRate: 120, indexer: 'CDI', indexerAnnualRate: 10 },
                start,
                [end],
            ),
        ).toMatchObject({ points: [{ projected: 112000 }] }));
    it('consolidates separately and reports exclusions', () => {
        const p = projectPortfolio(
            [
                { id: 'a', assumptions: base },
                { id: 'b', assumptions: { ...base, initialBalanceInCents: '200000', expectedRate: -10 } },
                { id: 'c', assumptions: null },
            ],
            start,
            [end],
        );
        expect(p).toMatchObject({
            included: ['a', 'b'],
            excluded: [{ id: 'c' }],
            total: 3,
            points: [{ projected: 292000, baseline: 300000, gain: -8000 }],
        });
    });
    it('models illustrative gain tax and rejects incompatible reference dates', () => {
        expect(
            projectInvestment({ ...base, costsAndTaxes: 'EXPLICIT', annualCostRate: 0, gainTaxRate: 20 }, start, [end]),
        ).toMatchObject({ points: [{ projected: 109600, gain: 9600 }], gross: false });
        expect(projectInvestment(base, '2025-12-01', ['2026-06-01'])).toEqual({
            reason: 'Data de referência posterior ao início da projeção',
        });
    });
    it('rolls earlier assumptions forward to the start and measures gains from there', () => {
        // Saved on 2026-01-01; projected from 2027-01-01 (one year later) for another year.
        const result = projectInvestment(base, end, [end, '2028-01-01']);
        expect(result).toMatchObject({
            points: [
                { date: end, projected: 112000, baseline: 112000, gain: 0, deposits: 0 },
                { date: '2028-01-01', projected: 125440, baseline: 112000, gain: 13440, deposits: 0 },
            ],
        });
    });
    it('folds flows between the reference and the start into the starting balance', () => {
        const withDeposit = {
            ...base,
            flows: [
                { date: '2026-07-01', type: 'DEPOSIT' as const, amountInCents: '50000' },
                { date: '2027-07-01', type: 'DEPOSIT' as const, amountInCents: '10000' },
            ],
        };
        const result = projectInvestment(withDeposit, end, [end, '2028-01-01']);
        if ('reason' in result) throw new Error(result.reason);
        const [first, last] = result.points;
        expect(first.deposits).toBe(0);
        expect(first.projected).toBeGreaterThan(112000 + 50000);
        expect(last.deposits).toBe(10000);
        expect(last.projected - last.baseline).toBe(last.gain);
        expect(last.baseline).toBe(first.baseline + 10000);
    });
    it('rejects withdrawals exceeding projected funds', () => {
        expect(
            projectInvestment(
                { ...base, flows: [{ date: '2026-02-01', type: 'WITHDRAWAL', amountInCents: '200000' }] },
                start,
                [end],
            ),
        ).toHaveProperty('reason');
    });
    it('preserves common dates and accounting identity', () => {
        const p = projectPortfolio([{ id: 'a', assumptions: base }], start, [start, '2026-07-01', end]);
        expect(p.points.map((x) => x.date)).toEqual([start, '2026-07-01', end]);
        for (const point of p.points) expect(point.projected - point.baseline).toBe(point.gain);
    });
});
