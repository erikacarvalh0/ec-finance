import { currentMonthStart } from '@/lib/local-date';
import type { LedgerMonth } from '@/modules/ledger/build';
import { getUserLedger, type LedgerDatabase } from '@/modules/ledger/repository';

const MONTHS = 6;

/**
 * The incomes page's summary and charts over the last six months, from the month
 * ledger: the same figures as the dashboard and planning. A recurring
 * income (a salary too) counts in every month it repeats, a received one with the amount actually
 * received, and a cancelled one not at all.
 */
export function summarizeIncomeMonths(months: LedgerMonth[]) {
    if (months.length !== MONTHS) throw new Error(`Expected ${MONTHS} months`);
    const totals = months.map((month) => month.incomeTotalInCents);
    const current = months[MONTHS - 1];
    const total = totals[MONTHS - 1];
    const previous = totals[MONTHS - 2];
    // ECDS palette: primary teal and acqua (light vs dark, told apart without hue).
    const types = [
        { type: 'RECURRING', name: 'Recorrente', color: '#00777A', cents: BigInt(0) },
        { type: 'OTHER', name: 'Eventual', color: '#58C9D4', cents: BigInt(0) },
    ];
    for (const income of current.incomes) {
        const type = types.find((item) => item.type === income.type);
        if (type) type.cents += income.effectiveAmountInCents;
    }
    return {
        summary: {
            total,
            average: (totals.reduce((sum, value) => sum + value, BigInt(0)) + BigInt(3)) / BigInt(MONTHS),
            variation: previous === BigInt(0) ? null : (Number(total - previous) / Number(previous)) * 100,
            count: current.incomes.filter((income) => income.status !== 'CANCELED').length,
        },
        charts: {
            months: months.map((month, index) => ({
                date: new Date(Date.UTC(month.year, month.month - 1, 1)),
                cents: totals[index],
            })),
            types,
            total,
        },
    };
}

export type IncomeOverview = ReturnType<typeof summarizeIncomeMonths>;

export async function getIncomeOverview(database: LedgerDatabase, userId: string, now = new Date()) {
    const thisMonth = currentMonthStart(now);
    const from = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - (MONTHS - 1), 1));
    return summarizeIncomeMonths(await getUserLedger(database, userId, from, MONTHS));
}
