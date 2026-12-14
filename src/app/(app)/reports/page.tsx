import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { ReportControls, ExportButton } from '@/components/reports/controls';
import { Card } from '@/components/ecds-v1/compat';
import styles from './page.module.css';
import { prisma } from '@/lib/prisma';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { listCategories } from '@/modules/categories/service';
import { summarizeCategorySpending } from '@/modules/reports/categories';
import { summarizeAnnualCashflow } from '@/modules/reports/annual';
import { parseReportMonthRange } from '@/modules/reports/filters';
import { formatCurrency } from '@/lib/money';
import { currentMonthStart } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { formatMonth } from '@/lib/format';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';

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
    const period = `${thisMonth.getUTCFullYear()}-${String(thisMonth.getUTCMonth() + 1).padStart(2, '0')}`;
    const annualFrom = new Date(Date.UTC(thisMonth.getUTCFullYear() - 1, 0, 1));
    // The two calendar years up to this month; this month's totals come from there too.
    const [months, annualMonths, categoryReport] = await Promise.all([
        getUserMonthlyCashflowReport(prisma, user.id, from, count, category),
        getUserMonthlyCashflowReport(prisma, user.id, annualFrom, 24),
        getCategoryBudgetReport(prisma, user.id, period),
    ]);
    const currentMonth = annualMonths.find((month) => month.period === period)!;
    const breakdown = summarizeCategorySpending(categoryReport.categories);
    const annual = [thisMonth.getUTCFullYear() - 1, thisMonth.getUTCFullYear()].map((year) =>
        summarizeAnnualCashflow(
            year,
            annualMonths.filter((month) => month.period.startsWith(`${year}-`)),
        ),
    );
    const maximum = months.reduce((max, item) => {
        const value = item.incomeInCents > item.expenseInCents ? item.incomeInCents : item.expenseInCents;
        return value > max ? value : max;
    }, BigInt(1));

    const income = months.reduce((sum, m) => sum + m.incomeInCents, BigInt(0));
    const expense = months.reduce((sum, m) => sum + m.expenseInCents, BigInt(0));
    const net = income - expense;
    const rate =
        income === BigInt(0)
            ? '—'
            : ((Number(net) / Number(income)) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
    const difference = currentMonth.expenseInCents - breakdown.totalInCents;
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
                <PageHeader
                    title="Relatórios financeiros"
                    description="Analise entradas e despesas registradas, sem projeções futuras ou investimentos como renda."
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
                {category && (
                    <p className={styles.note}>
                        Entradas não fazem parte do recorte por categoria de despesa. Resultado e taxa refletem esse
                        recorte; comparativo anual e distribuição mensal permanecem gerais.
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
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Evolução mensal — entradas e despesas</h2>
                        <p className={styles.legend}>
                            <span className={styles.incomeKey} /> Entradas <span className={styles.expenseKey} />{' '}
                            Despesas
                        </p>
                    </header>
                    <div className={styles.scroll}>
                        <div
                            className={styles.chart}
                            role="img"
                            aria-label="Barras agrupadas de entradas e despesas, escala comum a partir de zero. Dados na tabela seguinte."
                        >
                            <div className={styles.axis}>
                                {[4, 3, 2, 1, 0].map((n) => (
                                    <span key={n}>{formatCurrency((maximum * BigInt(n)) / BigInt(4))}</span>
                                ))}
                            </div>
                            <div className={styles.groups}>
                                {months.map((m) => (
                                    <div key={m.period} className={styles.group}>
                                        <div className={styles.bars}>
                                            <div
                                                className={styles.income}
                                                title={'Entradas: ' + formatCurrency(m.incomeInCents)}
                                                style={{
                                                    height:
                                                        Math.max(0, (Number(m.incomeInCents) / Number(maximum)) * 100) +
                                                        '%',
                                                }}
                                            />
                                            <div
                                                className={styles.expense}
                                                title={'Despesas: ' + formatCurrency(m.expenseInCents)}
                                                style={{
                                                    height:
                                                        Math.max(
                                                            0,
                                                            (Number(m.expenseInCents) / Number(maximum)) * 100,
                                                        ) + '%',
                                                }}
                                            />
                                        </div>
                                        <small>{monthLabel(m.period)}</small>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </Card>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Dados do período — {categoryLabel}</h2>
                        <ExportButton href={periodCsv} label="Exportar CSV dos dados do período" />
                    </header>
                    <DataTable label="Dados do período" numbers="after-first">
                        <thead>
                            <tr>
                                <th>Mês</th>
                                <th>Entradas</th>
                                <th>Despesas</th>
                                <th>Resultado</th>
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
                            <ExportButton href={annualCsv} label="Exportar CSV do comparativo anual" />
                        </header>
                        <p className={styles.note}>
                            {years[0]} e {years[1]}, todas as categorias, independente do filtro do relatório.
                        </p>
                        <DataTable label="Comparativo anual" numbers="after-first">
                            <thead>
                                <tr>
                                    <th>Ano</th>
                                    <th>Entradas</th>
                                    <th>Despesas</th>
                                    <th>Resultado</th>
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
                        <p className={styles.note}>Mês de referência: {formatMonth(period)} · todas as categorias</p>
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
                                <dt>Despesas do mês</dt>
                                <dd>{formatCurrency(currentMonth.expenseInCents)}</dd>
                            </div>
                        </dl>
                        <p className={styles.note}>
                            {difference > BigInt(0)
                                ? `${formatCurrency(difference)} em despesas do mês não entram na distribuição por categoria.`
                                : difference < BigInt(0)
                                  ? `A distribuição supera as despesas do mês em ${formatCurrency(-difference)}: os critérios de apropriação são distintos.`
                                  : 'Os totais coincidem neste mês.'}
                        </p>
                    </Card>
                </div>
            </div>
        </>
    );
}
