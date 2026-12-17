import { simulateCashflow, type ScenarioMonth, type ScenarioSettings } from './scenarios';

/** What Planejamento answers without any input: how much is left over the coming months. */
export interface PlanningSummary {
    /** The months' balances added up: what is left at the end of the horizon, before the bank balance. */
    endBalanceInCents: bigint;
    /** The month with the lowest balance; the earliest one on a tie. Null when there are no months. */
    lowest: { period: string; balanceInCents: bigint } | null;
    /** Months whose balance is below zero, in order. */
    negativePeriods: string[];
}

export function summarizePlanning(months: Array<{ period: string; balanceInCents: bigint }>): PlanningSummary {
    let endBalanceInCents = BigInt(0);
    let lowest: PlanningSummary['lowest'] = null;
    const negativePeriods: string[] = [];
    for (const month of months) {
        endBalanceInCents += month.balanceInCents;
        if (!lowest || month.balanceInCents < lowest.balanceInCents) {
            lowest = { period: month.period, balanceInCents: month.balanceInCents };
        }
        if (month.balanceInCents < BigInt(0)) negativePeriods.push(month.period);
    }
    return { endBalanceInCents, lowest, negativePeriods };
}

export const NO_SIMULATION: ScenarioSettings = { incomeChangePercent: 0, expenseChangePercent: 0 };

export function isSimulating(settings: ScenarioSettings) {
    return settings.incomeChangePercent !== 0 || settings.expenseChangePercent !== 0;
}

/**
 * The simulated balance of each month, with incomes and expenses changed by
 * the given percentages: the same math as the former scenario A.
 */
export function simulatePlanning(months: ScenarioMonth[], settings: ScenarioSettings) {
    return simulateCashflow(months, settings).map((month) => ({
        period: month.period,
        balanceInCents: month.simulatedBalanceInCents,
    }));
}
