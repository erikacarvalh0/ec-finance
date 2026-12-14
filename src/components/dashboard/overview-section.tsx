import { FinancialIndicators } from '@/components/FinancialIndicators';
import { FinancialOverview } from '@/components/dashboard/financial-overview';
import {
    loadFixedExpenses,
    loadIndicators,
    loadRecentMonths,
    loadLedgerMonth,
    type DashboardScope,
} from '@/modules/dashboard/queries';
import { getOverdueExpenseTotals } from '@/modules/forecast/overdue';
import { currentMonthStart } from '@/lib/local-date';

export async function OverviewSection({ userId, year, month }: DashboardScope) {
    const now = new Date();
    const thisMonth = currentMonthStart(now);
    const [ledger, fixed, recentMonths] = await Promise.all([
        loadLedgerMonth(userId, year, month),
        loadFixedExpenses(userId, year, month),
        loadRecentMonths(userId, thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() + 1),
    ]);
    const overdue = getOverdueExpenseTotals(
        recentMonths.flatMap((item) => item.expenses),
        now,
    );

    return (
        <FinancialOverview
            balance={Number(ledger.balanceInCents)}
            fixed={Number(fixed.totalInCents)}
            overdue={Number(overdue.totalInCents)}
        />
    );
}

export async function IndicatorsSection({ userId, year, month }: DashboardScope) {
    return <FinancialIndicators data={await loadIndicators(userId, year, month)} />;
}
