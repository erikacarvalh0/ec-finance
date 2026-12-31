import type { Metadata } from 'next';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { listExpenseTableRecords } from '@/modules/expenses/table-history';
import { ExpenseTable } from '@/components/ExpenseTable';
import { PaymentNotices } from '@/components/cards/payment-notices';
import { Notice } from '@/components/notice';
import { LiveListGate } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { ExpenseHistoryHeader } from '@/components/ExpenseHistoryHeader';
import { ExpenseFilters } from '@/components/ExpenseFilters';
import { ExpenseHeader } from '@/components/ExpenseHeader';
import { resolveExpenseHistoryView } from '@/modules/expenses/history-visibility';
import { buildExpenseRows, loadExpenseRowContext } from './rows';
import { PeriodIndicators } from '@/components/period-indicators';
import { MonthIndicators } from './indicators';
import { parseExpensesView, type ExpensesSearchParams } from './view';

import styles from './page.module.css';
import { requirePageUser } from '@/lib/auth/require-user';

export const metadata: Metadata = { title: 'Despesas | Finance' };

export const dynamic = 'force-dynamic';

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<ExpensesSearchParams> }) {
    const user = await requirePageUser();

    const { filters, range, selectedMonth, archiveRequested } = parseExpensesView(await searchParams);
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
        listExpenseTableRecords(prisma, user.id, { ...filters, archived }),
        loadExpenseRowContext(prisma, user.id),
        range.option ? null : getUserMonthlyCashflowReport(prisma, user.id, sixMonthsAgo, 6),
    ]);

    const counted = history.filter(({ entry }) => entry.status !== 'CANCELED');
    const rows = buildExpenseRows(history, { archived, cards, categories });

    return (
        <>
            <div className={`finance-page ${styles['expenses-page']}`}>
                <ExpenseHeader cards={cards} categories={categories} month={selectedMonth} />
                {!archived && !range.option && <PaymentNotices userId={user.id} period={selectedMonth} />}
                {monthlyReport ? (
                    <MonthIndicators report={monthlyReport} />
                ) : (
                    <PeriodIndicators
                        label="Indicadores de despesas"
                        icon="expense"
                        range={range}
                        totalInCents={counted.reduce((sum, { entry }) => sum + entry.effectiveAmountInCents, BigInt(0))}
                        months={counted.map(({ month }) => month)}
                    />
                )}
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
                            range={range}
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
                                <details>
                                    <summary>Ver exemplo</summary>
                                    Num cartão que fecha dia 26 e vence dia 3, uma compra de 20/11 entra na fatura de
                                    novembro e aparece em novembro (ou em dezembro, se você paga no vencimento). Por
                                    isso a tabela mostra o vencimento da fatura e, ao lado, a data da compra.
                                </details>
                            </Notice>
                        )}
                        <ExpenseTable
                            rows={rows}
                            categories={archived ? undefined : categories}
                            cards={cards.map(({ id, name }) => ({ id, name }))}
                        />
                    </Card>
                </LiveListGate>
            </div>
        </>
    );
}
