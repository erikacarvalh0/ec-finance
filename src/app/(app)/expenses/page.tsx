import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { listExpenseTableRecords } from '@/modules/expenses/table-history';
import { ExpenseTable } from '@/components/ExpenseTable';
import { BulkCategoryForm } from '@/components/finance/bulk-category-form';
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
import { requirePageUser } from '@/lib/auth/require-user';
import { formatPercent } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<ExpensesSearchParams> }) {
    const user = await requirePageUser();

    const { filters, selectedMonth, archiveRequested } = parseExpensesView(await searchParams);
    const { type, paymentMethod, search, status, categoryId } = filters;
    const now = new Date();
    const thisMonth = currentMonthStart(now);
    const sixMonthsAgo = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 5, 1));
    const [manualCount, importedCount, archivedCount] = await Promise.all([
        prisma.expense.count({ where: { userId: user.id, archivedAt: null } }),
        // Imported card purchases are expenses too: they alone make the history visible.
        prisma.transaction.count({ where: { userId: user.id } }),
        prisma.expense.count({ where: { userId: user.id, archivedAt: { not: null } } }),
    ]);
    const activeCount = manualCount + importedCount;
    const { visible, archived } = resolveExpenseHistoryView(activeCount, archivedCount, archiveRequested);
    const [history, { cards, transactions, categories }, monthlyReport] = await Promise.all([
        listExpenseTableRecords(prisma, user.id, { ...filters, month: selectedMonth, archived }),
        loadExpenseRowContext(prisma, user.id),
        getUserMonthlyCashflowReport(prisma, user.id, sixMonthsAgo, 6),
    ]);

    const total = monthlyReport[5].expenseInCents;
    const previous = monthlyReport[4].expenseInCents;
    const average = (monthlyReport.reduce((sum, item) => sum + item.expenseInCents, BigInt(0)) + BigInt(3)) / BigInt(6);
    const variation = previous === BigInt(0) ? null : Number(total - previous) / Number(previous);

    const rows = buildExpenseRows(history, { month: selectedMonth, archived, cards, transactions, categories });

    return (
        <>
            <div className={`finance-page ${styles['expenses-page']}`}>
                <ExpenseHeader cards={cards} categories={categories} />
                <IndicatorGrid label="Indicadores de despesas">
                    <IndicatorCard title="Total do mês" value={formatCurrency(total)} icon="expense" />
                    <IndicatorCard
                        title="Média mensal"
                        value={formatCurrency(average)}
                        icon="average"
                        detail="Últimos 6 meses"
                    />
                    <IndicatorCard
                        title="Variação"
                        value={variation === null ? '—' : formatPercent(variation, { signed: true })}
                        icon="variation"
                        tone={
                            variation === null || variation === 0 ? undefined : variation > 0 ? 'negative' : 'positive'
                        }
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
                        <ExpenseFilters
                            archived={archived}
                            search={search}
                            type={type}
                            paymentMethod={paymentMethod}
                            month={selectedMonth}
                            categoryId={categoryId}
                            categories={categories}
                            status={status}
                        />
                        <ExpenseTable rows={rows} />
                        {!archived && history.length > 1 && (
                            <details className={styles['expenses-page__bulk']}>
                                <summary>Reclassificar várias despesas</summary>
                                <BulkCategoryForm
                                    rows={[
                                        ...new Map(
                                            history.flatMap(({ expense }) =>
                                                expense
                                                    ? [
                                                          [
                                                              expense.id,
                                                              {
                                                                  id: expense.id,
                                                                  description: expense.description,
                                                                  categoryId: expense.categoryId,
                                                              },
                                                          ] as const,
                                                      ]
                                                    : [],
                                            ),
                                        ).values(),
                                    ]}
                                    categories={categories}
                                />
                            </details>
                        )}
                    </Card>
                </LiveListGate>
            </div>
        </>
    );
}
