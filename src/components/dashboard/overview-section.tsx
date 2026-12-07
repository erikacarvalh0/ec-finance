import { FinancialIndicators } from '@/components/FinancialIndicators';
import { FinancialOverview } from '@/components/dashboard/financial-overview';
import {
    loadFixedExpenses,
    loadIndicators,
    loadRecentMonths,
    loadRecordedMonth,
    type DashboardScope,
} from '@/modules/dashboard/queries';
import { getOverdueExpenseTotals } from '@/modules/forecast/overdue';
import { summarizeDashboardRecordedCashflow } from '@/modules/reports/dashboard-cashflow';
import { currentMonthStart } from '@/lib/local-date';

export async function OverviewSection({ userId, year, month }: DashboardScope) {
    const now = new Date();
    const thisMonth = currentMonthStart(now);
    const [recordedMonths, fixed, recentMonths] = await Promise.all([
        loadRecordedMonth(userId, year, month),
        loadFixedExpenses(userId, year, month),
        loadRecentMonths(userId, thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() + 1),
    ]);
    const recorded = summarizeDashboardRecordedCashflow(recordedMonths);
    const overdue = getOverdueExpenseTotals(
        recentMonths.flatMap((item) => item.expenses),
        now,
    );

    return (
        <FinancialOverview
            balance={Number(recorded.netInCents)}
            fixed={Number(fixed.totalInCents)}
            overdue={Number(overdue.totalInCents)}
        />
    );
}

export async function IndicatorsSection({ userId, year, month }: DashboardScope) {
    return <FinancialIndicators data={await loadIndicators(userId, year, month)} />;
}
