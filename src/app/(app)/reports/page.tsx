import type { Metadata } from 'next';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { ReportControls, ExportButton } from '@/components/reports/controls';
import { Letterhead } from '@/components/reports/letterhead';
import { PdfButton } from '@/components/reports/pdf-button';
import { Card } from '@/components/ecds-v1/compat';
import './print.css';
import styles from './page.module.css';
import { prisma } from '@/lib/prisma';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { getUserLedger } from '@/modules/ledger/repository';
import { listCategories } from '@/modules/categories/service';
import { sumCategorySpending, summarizeCategorySpending } from '@/modules/reports/categories';
import { summarizeAnnualCashflow } from '@/modules/reports/annual';
import { parseReportMonthRange } from '@/modules/reports/filters';
import { formatCurrency } from '@/lib/money';
import { currentMonthStart } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { formatMonth } from '@/lib/format';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { CashflowChart } from '@/components/cashflow-chart';

export const metadata: Metadata = { title: 'Relatórios | Finance' };

export const dynamic = 'force-dynamic';

export default async function ReportsPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string; to?: string; category?: string }>;
}) {
    const user = await requirePageUser();

    const now = new Date();
    const filters = await searchParams;
    let invalid = false;
    let range: ReturnType<typeof parseReportMonthRange>;
    try {
        range = parseReportMonthRange(filters, now);
    } catch {
        invalid = true;
        range = parseReportMonthRange({}, now);
    }
    const { from, count } = range;
    const categories = await listCategories(prisma, user.id);
    const category =
        typeof filters.category === 'string' &&
        (filters.category === 'uncategorized' || categories.some((item) => item.id === filters.category))
            ? filters.category
            : undefined;
    const thisMonth = currentMonthStart(now);
    const annualFrom = new Date(Date.UTC(thisMonth.getUTCFullYear() - 1, 0, 1));
    // The annual comparison covers the two calendar years up to this month.
    const [months, annualMonths, periodLedger] = await Promise.all([
        getUserMonthlyCashflowReport(prisma, user.id, from, count, category),
        getUserMonthlyCashflowReport(prisma, user.id, annualFrom, 24),
        // Spending by category follows the chosen period, for every category.
        getUserLedger(prisma, user.id, from, count),
    ]);
    const spending = sumCategorySpending(periodLedger, categories);
    const breakdown = summarizeCategorySpending(spending.categories);
    const annual = [thisMonth.getUTCFullYear() - 1, thisMonth.getUTCFullYear()].map((year) =>
        summarizeAnnualCashflow(
            year,
            annualMonths.filter((month) => month.period.startsWith(`${year}-`)),
        ),
    );
    const income = months.reduce((sum, m) => sum + m.incomeInCents, BigInt(0));
    const expense = months.reduce((sum, m) => sum + m.expenseInCents, BigInt(0));
    const net = income - expense;
    const rate =
        income === BigInt(0)
            ? '—'
            : ((Number(net) / Number(income)) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
    const uncategorized = spending.expenseInCents - breakdown.totalInCents;
    const monthLabel = (p: string) => formatMonth(p, 'short');
    const firstPeriod = range.from.toISOString().slice(0, 7);
    const categoryLabel = category
        ? category === 'uncategorized'
            ? 'sem categoria'
            : (categories.find((c) => c.id === category)?.name ?? '')
        : 'todas as categorias';
    const periodCsv =
        '/api/reports/cashflow?' +
        new URLSearchParams({ from: firstPeriod, to: range.lastPeriod, ...(category ? { category } : {}) });
    const years = [thisMonth.getUTCFullYear() - 1, thisMonth.getUTCFullYear()];
    const annualCsv = '/api/reports/annual?' + new URLSearchParams({ from: String(years[0]), to: String(years[1]) });
    return (
        <>
            <div className={`finance-page ${styles.page}`}>
                <Letterhead
                    period={
                        firstPeriod === range.lastPeriod
                            ? formatMonth(firstPeriod)
                            : `${formatMonth(firstPeriod)} a ${formatMonth(range.lastPeriod)}`
                    }
                    category={categoryLabel}
                    now={now}
                />
                <div className={styles.screenOnly}>
                    <PageHeader
                        title="Relatórios financeiros"
                        description="Analise entradas e despesas registradas, sem projeções futuras ou investimentos como renda."
                        actions={
                            <PdfButton
                                fileName={`Relatório financeiro ${[...new Set([firstPeriod, range.lastPeriod])].join(' a ')} - Finance`}
                            />
                        }
                    />
                    <ReportControls
                        key={range.from.toISOString() + range.lastPeriod + category}
                        from={range.from.toISOString().slice(0, 7)}
                        to={range.lastPeriod}
                        category={category ?? ''}
                        categories={categories}
                        invalid={invalid}
                    />
                    <p className={styles.note}>
                        Período aplicado: {monthLabel(firstPeriod)} a {monthLabel(range.lastPeriod)} · {categoryLabel}
                    </p>
                </div>
                {category && (
                    <p className={styles.note}>
                        Entradas não fazem parte do recorte por categoria de despesa. Resultado e taxa refletem esse
                        recorte. O comparativo anual e as despesas por categoria continuam com todas as categorias.
                    </p>
                )}
                <IndicatorGrid label="Indicadores do relatório">
                    <IndicatorCard title="Entradas" value={formatCurrency(income)} icon="income" />
                    <IndicatorCard title="Despesas" value={formatCurrency(expense)} icon="expense" />
                    <IndicatorCard
                        title="Resultado"
                        value={formatCurrency(net)}
                        icon="balance"
                        tone={net < BigInt(0) ? 'negative' : undefined}
                    />
                    <IndicatorCard
                        title="Taxa de economia"
                        value={rate}
                        icon="percentage"
                        detail={income === BigInt(0) ? 'Não calculada sem entradas.' : undefined}
                    />
                </IndicatorGrid>
                <CashflowChart
                    title="Evolução mensal — entradas e despesas"
                    label="Barras agrupadas de entradas e despesas, escala comum a partir de zero. Dados na tabela seguinte."
                    months={months}
                />
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Dados do período — {categoryLabel}</h2>
                        <span className={styles.screenOnly}>
                            <ExportButton href={periodCsv} label="Exportar CSV dos dados do período" />
                        </span>
                    </header>
                    <DataTable label="Dados do período" numbers="after-first">
                        <thead>
                            <tr>
                                <th scope="col">Mês</th>
                                <th scope="col">Entradas</th>
                                <th scope="col">Despesas</th>
                                <th scope="col">Resultado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {months.map((m) => (
                                <tr key={m.period}>
                                    <td>{monthLabel(m.period)}</td>
                                    <td>{formatCurrency(m.incomeInCents)}</td>
                                    <td>{formatCurrency(m.expenseInCents)}</td>
                                    <td>{formatCurrency(m.netInCents)}</td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th>Total</th>
                                <td>{formatCurrency(income)}</td>
                                <td>{formatCurrency(expense)}</td>
                                <td>{formatCurrency(net)}</td>
                            </tr>
                        </tfoot>
                    </DataTable>
                </Card>
                <div className={styles.panels}>
                    <Card padding="lg">
                        <header className={styles.sectionHeader}>
                            <h2>Comparativo anual</h2>
                            <span className={styles.screenOnly}>
                                <ExportButton href={annualCsv} label="Exportar CSV do comparativo anual" />
                            </span>
                        </header>
                        <p className={styles.note}>
                            {years[0]} e {years[1]}, todas as categorias, independente do filtro do relatório.
                        </p>
                        <DataTable label="Comparativo anual" numbers="after-first">
                            <thead>
                                <tr>
                                    <th scope="col">Ano</th>
                                    <th scope="col">Entradas</th>
                                    <th scope="col">Despesas</th>
                                    <th scope="col">Resultado</th>
                                </tr>
                            </thead>
                            <tbody>
                                {annual.map((a) => (
                                    <tr key={a.year}>
                                        <td>{a.year}</td>
                                        <td>{formatCurrency(a.incomeInCents)}</td>
                                        <td>{formatCurrency(a.expenseInCents)}</td>
                                        <td>{formatCurrency(a.netInCents)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTable>
                    </Card>
                    <Card padding="lg">
                        <header className={styles.sectionHeader}>
                            <h2>Despesas por categoria</h2>
                        </header>
                        <p className={styles.note}>
                            Período aplicado: {monthLabel(firstPeriod)} a {monthLabel(range.lastPeriod)} · todas as
                            categorias
                        </p>
                        {breakdown.categories.length === 0 ? (
                            <EmptyState compact message="Nenhum gasto categorizado registrado." />
                        ) : (
                            <ul className={styles.categories}>
                                {breakdown.categories.map((c) => {
                                    const share = (Number(c.spentInCents) / Number(breakdown.totalInCents)) * 100;
                                    return (
                                        <li key={c.categoryId} className={styles.category}>
                                            <span className={styles.categoryName}>{c.name}</span>
                                            <span className={styles.categoryValue}>
                                                {formatCurrency(c.spentInCents)} ·{' '}
                                                {share.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                                            </span>
                                            <progress
                                                max={100}
                                                value={share}
                                                aria-label={'Participação de ' + c.name}
                                            />
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        <dl className={styles.totals}>
                            <div>
                                <dt>Total categorizado</dt>
                                <dd>{formatCurrency(breakdown.totalInCents)}</dd>
                            </div>
                            <div>
                                <dt>Despesas do período</dt>
                                <dd>{formatCurrency(spending.expenseInCents)}</dd>
                            </div>
                        </dl>
                        <p className={styles.note}>
                            {uncategorized > BigInt(0)
                                ? `${formatCurrency(uncategorized)} em despesas sem categoria não entram na distribuição.`
                                : 'Todas as despesas do período têm categoria.'}
                        </p>
                    </Card>
                </div>
            </div>
        </>
    );
}
