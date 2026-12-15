import { describe, expect, it } from 'vitest';
import { isSimulating, NO_SIMULATION, simulatePlanning, summarizePlanning } from './planning';

const cents = (n: number) => BigInt(n);

describe('summarizePlanning', () => {
    it('adds the balances up and finds the lowest and the negative months', () => {
        const summary = summarizePlanning([
            { period: '2027-01', balanceInCents: cents(50000) },
            { period: '2027-02', balanceInCents: cents(-12000) },
            { period: '2027-03', balanceInCents: cents(-30000) },
            { period: '2027-04', balanceInCents: cents(8000) },
        ]);
        expect(summary.endBalanceInCents).toBe(cents(16000));
        expect(summary.lowest).toEqual({ period: '2027-03', balanceInCents: cents(-30000) });
        expect(summary.negativePeriods).toEqual(['2027-02', '2027-03']);
    });

    it('keeps the earliest month on a tie, and has no lowest month without months', () => {
        expect(
            summarizePlanning([
                { period: '2027-01', balanceInCents: cents(100) },
                { period: '2027-02', balanceInCents: cents(100) },
            ]).lowest?.period,
        ).toBe('2027-01');
        expect(summarizePlanning([])).toEqual({ endBalanceInCents: cents(0), lowest: null, negativePeriods: [] });
    });

    it('does not count a zero balance as negative', () => {
        expect(summarizePlanning([{ period: '2027-01', balanceInCents: cents(0) }]).negativePeriods).toEqual([]);
    });
});

describe('simulatePlanning', () => {
    // The numbers of the former scenario A tests, so the simulation keeps today's values.
    it('changes incomes and expenses by their own percentage', () => {
        expect(
            simulatePlanning([{ period: '2026-11', incomeInCents: cents(100000), expenseInCents: cents(80000) }], {
                incomeChangePercent: 10,
                expenseChangePercent: -10,
            }),
        ).toEqual([{ period: '2026-11', balanceInCents: cents(38000) }]);
    });

    it('rounds to whole cents', () => {
        expect(
            simulatePlanning([{ period: '2026-11', incomeInCents: cents(101), expenseInCents: cents(103) }], {
                incomeChangePercent: 50,
                expenseChangePercent: -50,
            })[0].balanceInCents,
        ).toBe(cents(100));
    });

    it('changes nothing with zero percentages', () => {
        const months = [
            { period: '2027-01', incomeInCents: cents(100000), expenseInCents: cents(80000) },
            { period: '2027-02', incomeInCents: cents(100000), expenseInCents: cents(120000) },
        ];
        expect(simulatePlanning(months, NO_SIMULATION).map((m) => m.balanceInCents)).toEqual([
            cents(20000),
            cents(-20000),
        ]);
        expect(isSimulating(NO_SIMULATION)).toBe(false);
        expect(isSimulating({ incomeChangePercent: 0, expenseChangePercent: -5 })).toBe(true);
    });

    it('rejects percentages outside −100 to 1000 or with decimals', () => {
        const months = [{ period: '2027-01', incomeInCents: cents(1), expenseInCents: cents(1) }];
        for (const settings of [
            { incomeChangePercent: -101, expenseChangePercent: 0 },
            { incomeChangePercent: 0, expenseChangePercent: 1001 },
            { incomeChangePercent: 7.5, expenseChangePercent: 0 },
        ]) {
            expect(() => simulatePlanning(months, settings)).toThrow();
        }
    });
});
