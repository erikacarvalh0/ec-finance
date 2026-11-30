import { redirect } from 'next/navigation';
import { CashflowChart } from '@/components/dashboard/cashflow-chart';
import { ExpensesByCategory } from '@/components/dashboard/expenses-by-category';
import { FinancialSummary } from '@/components/dashboard/financial-summary';
import { FinancialOverview } from '@/components/dashboard/financial-overview';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { AppShell } from '@/components/layout/app-shell';
import { BudgetSummaryCard } from '@/components/dashboard/budget-summary-card';
import { CardTransactionsCard } from '@/components/dashboard/card-transactions-card';
import { FixedExpensesCard } from '@/components/dashboard/fixed-expenses-card';
import { ForecastTableCard } from '@/components/dashboard/forecast-table-card';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getDashboardOverview, parseDashboardMonth } from '@/modules/dashboard/overview';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
    searchParams,
}: {
    searchParams: Promise<{ month?: string | string[] }>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const now = new Date();
    const selected = parseDashboardMonth((await searchParams).month, now);
    const { fixed, transactions, forecast, budgetReport, recorded, overdue } = await getDashboardOverview(
        prisma,
        session.user.id,
        selected,
        now,
    );

    return (
        <AppShell>
            <DashboardHeader
                name={session.user.name ?? session.user.email}
                month={selected.period}
            />
            <FinancialSummary
                income={Number(recorded.incomeInCents)}
                expenses={Number(recorded.expenseInCents)}
                balance={Number(recorded.netInCents)}
            />
            <CashflowChart
                income={Number(recorded.incomeInCents)}
                expenses={Number(recorded.expenseInCents)}
            />
            <ExpensesByCategory
                categories={budgetReport.categories.map(category => ({
                    name: category.name,
                    cents: Number(category.spentInCents),
                }))}
            />
            <FinancialOverview
                fixed={Number(fixed.totalInCents)}
                overdue={Number(overdue.totalInCents)}
                count={overdue.count}
                transactions={transactions.length}
            />
            <BudgetSummaryCard categories={budgetReport.categories} />
            <ForecastTableCard months={forecast} />
            <FixedExpensesCard fixed={fixed} />
            <CardTransactionsCard transactions={transactions} />
        </AppShell>
    );
}
