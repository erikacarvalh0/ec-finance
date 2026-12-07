import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { listExpenseTableRecords } from '@/modules/expenses/table-history';
import { ExpenseTable } from '@/components/ExpenseTable';
import { LiveListGate } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { ExpenseHistoryHeader } from '@/components/ExpenseHistoryHeader';
import { ExpenseFilters } from '@/components/ExpenseFilters';
import { ExpenseHeader } from '@/components/ExpenseHeader';
import { resolveExpenseHistoryView } from '@/modules/expenses/history-visibility';
import { buildExpenseRows, loadExpenseRowContext } from './rows';
import { parseExpensesView, type ExpensesSearchParams } from './view';
import { formatCurrency } from '@/lib/money';

import styles from './page.module.css';
import { currentMonthStart } from '@/lib/local-date';

export const dynamic = 'force-dynamic';


export default async function ExpensesPage({
    searchParams,
}: {
    searchParams: Promise<ExpensesSearchParams>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const { filters, selectedMonth, archiveRequested } = parseExpensesView(await searchParams);
    const { type, paymentMethod, search, status, categoryId } = filters;
    const now = new Date();
    const thisMonth = currentMonthStart(now);
    const sixMonthsAgo = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 5, 1));
    const [activeCount, archivedCount] = await Promise.all([
        prisma.expense.count({ where: { userId: session.user.id, archivedAt: null } }),
        prisma.expense.count({ where: { userId: session.user.id, archivedAt: { not: null } } }),
    ]);
    const { visible, archived } = resolveExpenseHistoryView(
        activeCount,
        archivedCount,
        archiveRequested,
    );
    const [history, { cards, transactions, categories }, monthlyReport] = await Promise.all([
        listExpenseTableRecords(prisma, session.user.id, { ...filters, month: selectedMonth, archived }),
        loadExpenseRowContext(prisma, session.user.id),
        getUserMonthlyCashflowReport(prisma, session.user.id, sixMonthsAgo, 6),
    ]);

    const total = monthlyReport[5].expenseInCents;
    const previous = monthlyReport[4].expenseInCents;
    const average = (monthlyReport.reduce((sum, item) => sum + item.expenseInCents, BigInt(0)) + BigInt(3)) / BigInt(6);
    const variation = previous === BigInt(0) ? null : Number(total - previous) / Number(previous);
    const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });

    const rows = buildExpenseRows(history, { month: selectedMonth, status, archived, cards, transactions, categories });

    return (
        <>
            <div className={`finance-page ${styles['expenses-page']}`}>
            <ExpenseHeader cards={cards} categories={categories} />
            <IndicatorGrid label="Indicadores de despesas">
                <IndicatorCard
                    title="Total do mês"
                    value={formatCurrency(total)}
                    icon="expense"
                />
                <IndicatorCard
                    title="Média mensal"
                    value={formatCurrency(average)}
                    icon="average"
                    detail="Últimos 6 meses"
                />
                <IndicatorCard
                    title="Variação"
                    value={variation === null ? '—' : percent.format(variation)}
                    icon="variation"
                    tone={variation === null || variation === 0 ? undefined : variation > 0 ? 'negative' : 'positive'}
                    detail={variation === null ? 'Sem base de comparação' : 'Versus mês anterior'}
                />
            </IndicatorGrid>
            <LiveListGate liveKey={LIVE_LISTS.expenses} visible={visible}>
                <Card padding="lg">
                    <ExpenseHistoryHeader
                        archived={archived}
                        hasArchived={archivedCount > 0}
                        hasActive={activeCount > 0}
                    />
                    <ExpenseFilters archived={archived} search={search} type={type} paymentMethod={paymentMethod} month={selectedMonth} categoryId={categoryId} categories={categories} status={status} />
                    <ExpenseTable rows={rows} />
                </Card>
            </LiveListGate>
            </div>
        </>
    );
}
