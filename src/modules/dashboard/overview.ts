import type { PrismaClient } from '@prisma/client';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { getMonthlyFixedExpenses } from '@/modules/finance/monthly';
import { getOverdueExpenseTotals } from '@/modules/forecast/overdue';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { summarizeDashboardRecordedCashflow } from '@/modules/reports/dashboard-cashflow';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { listMonthCardTransactions } from '@/modules/transactions/queries';

const PERIOD = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

export type DashboardMonth = { year: number; month: number; period: string };

/** Reads the `?month=YYYY-MM` filter, falling back to the current UTC month. */
export function parseDashboardMonth(requested: unknown, now: Date): DashboardMonth {
    const valid = typeof requested === 'string' && PERIOD.test(requested);
    const year = valid ? Number(requested.slice(0, 4)) : now.getUTCFullYear();
    const month = valid ? Number(requested.slice(5)) : now.getUTCMonth() + 1;

    return { year, month, period: `${year}-${String(month).padStart(2, '0')}` };
}

/** Loads everything the dashboard shows for the selected month. */
export async function getDashboardOverview(
    database: PrismaClient,
    userId: string,
    { year, month, period }: DashboardMonth,
    now: Date,
) {
    const selectedMonth = new Date(Date.UTC(year, month - 1, 1));
    const [fixed, transactions, forecast, recentMonths, budgetReport, recordedMonths] = await Promise.all([
        getMonthlyFixedExpenses(database, userId, year, month),
        listMonthCardTransactions(database, userId, year, month),
        getUserCashflowForecast(database, userId, selectedMonth, 6),
        getUserCashflowForecast(
            database,
            userId,
            new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, 1)),
            7,
        ),
        getCategoryBudgetReport(database, userId, period),
        getUserMonthlyCashflowReport(database, userId, selectedMonth, 1),
    ]);

    return {
        fixed,
        transactions,
        forecast,
        budgetReport,
        recorded: summarizeDashboardRecordedCashflow(recordedMonths),
        overdue: getOverdueExpenseTotals(
            recentMonths.flatMap((item) => item.expenses),
            now,
        ),
    };
}

export type DashboardOverview = Awaited<ReturnType<typeof getDashboardOverview>>;
