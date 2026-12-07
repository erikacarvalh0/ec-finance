import { describe, it, expect } from 'vitest';
import { compareCashflowScenarios } from './comparison';
describe('planning horizon', () => {
    const zero = { incomeChangePercent: 0, expenseChangePercent: 0 };
    it('adjusts income and expenses separately', () => {
        const rows = compareCashflowScenarios(
            [{ period: '2026-11', incomeInCents: BigInt(100000), expenseInCents: BigInt(80000) }],
            zero,
            { incomeChangePercent: 10, expenseChangePercent: -10 },
        );
        expect(rows[0].firstBalanceInCents).toBe(BigInt(20000));
        expect(rows[0].secondBalanceInCents).toBe(BigInt(38000));
        expect(rows[0].differenceInCents).toBe(BigInt(18000));
    });
    it('reproduces reference totals using synthetic gross inputs', () => {
        const rows = compareCashflowScenarios(
            Array.from({ length: 6 }, (_, i) => ({
                period: new Date(Date.UTC(2026, 10 + i, 1)).toISOString().slice(0, 7),
                incomeInCents: BigInt(i === 0 ? 1432800 : 0),
                expenseInCents: BigInt(i === 0 ? 0 : 320000),
            })),
            zero,
            zero,
        );
        let total = BigInt(0);
        expect(rows.map((row) => (total += row.firstBalanceInCents))).toEqual(
            [1432800, 1112800, 792800, 472800, 152800, -167200].map((n) => BigInt(n)),
        );
        expect(rows.filter((row) => row.firstBalanceInCents < BigInt(0))).toHaveLength(5);
    });
});
