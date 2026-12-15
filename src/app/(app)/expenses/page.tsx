import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { listExpenseTableRecords } from '@/modules/expenses/table-history';
import { ExpenseTable } from '@/components/ExpenseTable';
import { Notice } from '@/components/notice';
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
import { requirePageUser } from '@/lib/auth/require-user';
import { formatPercent } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<ExpensesSearchParams> }) {
    const user = await requirePageUser();

    const { filters, selectedMonth, archiveRequested } = parseExpensesView(await searchParams);
    const { type, paymentMethod, search, status, categoryId } = filters;
    // The indicators follow the month on screen, so "Total do mês" matches the table below.
    const [year, month] = selectedMonth.split('-').map(Number);
    const sixMonthsAgo = new Date(Date.UTC(year, month - 6, 1));
    const [activeCount, archivedCount] = await Promise.all([
        prisma.expense.count({ where: { userId: user.id, archivedAt: null } }),
        prisma.expense.count({ where: { userId: user.id, archivedAt: { not: null } } }),
    ]);
    const { visible, archived } = resolveExpenseHistoryView(activeCount, archivedCount, archiveRequested);
    const [history, { cards, categories }, monthlyReport] = await Promise.all([
        listExpenseTableRecords(prisma, user.id, { ...filters, month: selectedMonth, archived }),
        loadExpenseRowContext(prisma, user.id),
        getUserMonthlyCashflowReport(prisma, user.id, sixMonthsAgo, 6),
    ]);

    const total = monthlyReport[5].expenseInCents;
    const previous = monthlyReport[4].expenseInCents;
    const average = (monthlyReport.reduce((sum, item) => sum + item.expenseInCents, BigInt(0)) + BigInt(3)) / BigInt(6);
    const variation = previous === BigInt(0) ? null : Number(total - previous) / Number(previous);

    const rows = buildExpenseRows(history, { month: selectedMonth, archived, cards, categories });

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
                        {history.some(({ entry }) => entry.invoice) && (
                            <Notice tone="info">
                                <p>
                                    <strong>Compras no cartão contam no mês da fatura</strong>: o mês em que ela fecha
                                    ou, se você configurou assim no cartão, o mês do vencimento. É quando o dinheiro sai
                                    da sua conta (regime de caixa).
                                </p>
                                <p>
                                    Exemplo: num cartão que fecha dia 26 e vence dia 3, uma compra de 20/11 entra na
                                    fatura de novembro e aparece em novembro (ou em dezembro, se você paga no
                                    vencimento). Por isso a tabela mostra o vencimento da fatura e, ao lado, a data da
                                    compra.
                                </p>
                            </Notice>
                        )}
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
