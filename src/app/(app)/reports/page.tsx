import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { ReportControls, ExportControls } from '@/components/reports/controls';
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
    const [months, annualMonths, categoryReport, currentMonth] = await Promise.all([
        getUserMonthlyCashflowReport(prisma, user.id, from, count, category),
        getUserMonthlyCashflowReport(prisma, user.id, annualFrom, 24),
        getCategoryBudgetReport(prisma, user.id, period),
        getUserMonthlyCashflowReport(prisma, user.id, new Date(period + '-01T00:00:00Z'), 1),
    ]);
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
    const difference = currentMonth[0].expenseInCents - breakdown.totalInCents;
    const monthLabel = (p: string) => formatMonth(p, 'short');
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
                <p>
                    Período aplicado: {monthLabel(range.from.toISOString().slice(0, 7))} a{' '}
                    {monthLabel(range.lastPeriod)} ·{' '}
                    {category
                        ? category === 'uncategorized'
                            ? 'Sem categoria'
                            : categories.find((c) => c.id === category)?.name
                        : 'Todas as categorias'}
                </p>
                {category && (
                    <p>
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
                <section className={styles.card}>
                    <h2>Evolução mensal — entradas e despesas</h2>
                    <p>
                        <span className={styles.incomeKey} /> Entradas · <span className={styles.expenseKey} /> Despesas
                    </p>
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
                </section>
                <section className={styles.card}>
                    <header className={styles.header}>
                        <h2>Dados do período</h2>
                        <ExportControls kind="monthly" initial={range.lastPeriod} category={category} />
                    </header>
                    <div className={styles.scroll}>
                        <table>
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
                        </table>
                    </div>
                </section>
                <div className={styles.panels}>
                    <section className={styles.card}>
                        <h2>Comparativo anual</h2>
                        <p>
                            Escopo: {thisMonth.getUTCFullYear() - 1} e {thisMonth.getUTCFullYear()}, todas as
                            categorias, independente do filtro principal.
                        </p>
                        <ExportControls kind="annual" initial={String(thisMonth.getUTCFullYear())} />
                        <div className={styles.scroll}>
                            <table>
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
                            </table>
                        </div>
                    </section>
                    <section className={styles.card}>
                        <h2>Despesas por categoria</h2>
                        <p>Competência: {monthLabel(period)} · todas as categorias</p>
                        <p>
                            Total categorizado: <strong>{formatCurrency(breakdown.totalInCents)}</strong>
                        </p>
                        {breakdown.categories.length === 0 && <p>Nenhum gasto categorizado registrado.</p>}
                        {breakdown.categories.map((c) => {
                            const share = (Number(c.spentInCents) / Number(breakdown.totalInCents)) * 100;
                            return (
                                <div key={c.categoryId} className={styles.category}>
                                    <p>
                                        {c.name} · {formatCurrency(c.spentInCents)} ·{' '}
                                        {share.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
                                    </p>
                                    <progress max={100} value={share} aria-label={'Participação de ' + c.name} />
                                </div>
                            );
                        })}
                        <p>Despesas totais da competência: {formatCurrency(currentMonth[0].expenseInCents)}.</p>
                        {difference > BigInt(0) ? (
                            <p>
                                {formatCurrency(difference)} fora da distribuição apresentada; a classificação dessa
                                diferença não foi confirmada.
                            </p>
                        ) : difference < BigInt(0) ? (
                            <p>
                                A distribuição supera o relatório mensal em {formatCurrency(-difference)}. Os critérios
                                de apropriação são distintos.
                            </p>
                        ) : (
                            <p>Os totais coincidem neste mês.</p>
                        )}
                    </section>
                </div>
            </div>
        </>
    );
}
