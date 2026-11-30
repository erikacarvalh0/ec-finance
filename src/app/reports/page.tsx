import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { Page } from '@/components/Page';
import { ReportControls, ExportControls } from '@/components/reports/controls';
import styles from './page.module.css';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { summarizeCategorySpending } from '@/modules/reports/categories';
import { summarizeAnnualCashflow } from '@/modules/reports/annual';
import { formatReportCurrency as money } from '@/modules/reports/currency';
import { parseReportMonthRange } from '@/modules/reports/filters';

export const dynamic = 'force-dynamic';

export default async function ReportsPage({ searchParams }: {
    searchParams: Promise<{ from?: string; to?: string; category?: string }>;
}) {
    const session = await auth();
    if (!session?.user?.id) redirect('/sign-in');

    const now = new Date();
    const filters = await searchParams;
    let invalid=false;
    let range: ReturnType<typeof parseReportMonthRange>;
    try {
        range = parseReportMonthRange(filters, now);
    } catch {
        invalid=true;
        range = parseReportMonthRange({}, now);
    }
    const { from, count } = range;
    const categories = await prisma.category.findMany({
        where: { userId: session.user.id }, select: { id: true, name: true }, orderBy: { name: 'asc' },
    });
    const category = typeof filters.category === 'string' && (filters.category === 'uncategorized'
        || categories.some(item => item.id === filters.category)) ? filters.category : undefined;
    const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const annualFrom = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    const [months, annualMonths, categoryReport, currentMonth] = await Promise.all([
        getUserMonthlyCashflowReport(prisma, session.user.id, from, count, category),
        getUserMonthlyCashflowReport(prisma, session.user.id, annualFrom, 24),
        getCategoryBudgetReport(prisma, session.user.id, period),
        getUserMonthlyCashflowReport(prisma, session.user.id, new Date(period+'-01T00:00:00Z'), 1),
    ]);
    const breakdown = summarizeCategorySpending(categoryReport.categories);
    const annual = [now.getUTCFullYear() - 1, now.getUTCFullYear()].map((year) =>
        summarizeAnnualCashflow(year, annualMonths.filter((month) => month.period.startsWith(`${year}-`))),
    );
    const maximum = months.reduce((max, item) => {
        const value = item.incomeInCents > item.expenseInCents
            ? item.incomeInCents : item.expenseInCents;
        return value > max ? value : max;
    }, BigInt(1));

    const income=months.reduce((sum,m)=>sum+m.incomeInCents,BigInt(0));
    const expense=months.reduce((sum,m)=>sum+m.expenseInCents,BigInt(0));
    const net=income-expense;
    const rate=income===BigInt(0)?'—':(Number(net)/Number(income)*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
    const difference=currentMonth[0].expenseInCents-breakdown.totalInCents;
    const monthLabel=(p:string)=>new Date(p+'-01T00:00:00Z').toLocaleDateString('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'});
    return <Page><div className={`finance-page ${styles.page}`}>
        <header><h1>Relatórios financeiros</h1><p>Analise entradas e despesas registradas, sem projeções futuras ou investimentos como renda.</p></header>
        <ReportControls key={range.from.toISOString()+range.lastPeriod+category} from={range.from.toISOString().slice(0,7)} to={range.lastPeriod} category={category??''} categories={categories} invalid={invalid}/>
        <p>Período aplicado: {monthLabel(range.from.toISOString().slice(0,7))} a {monthLabel(range.lastPeriod)} · {category?category==='uncategorized'?'Sem categoria':categories.find(c=>c.id===category)?.name:'Todas as categorias'}</p>
        {category&&<p>Entradas não fazem parte do recorte por categoria de despesa. Resultado e taxa refletem esse recorte; comparativo anual e distribuição mensal permanecem gerais.</p>}
        <IndicatorGrid label="Indicadores do relatório">
            <IndicatorCard
                title="Entradas"
                value={money(income)}
                icon="income"
            />
            <IndicatorCard
                title="Despesas"
                value={money(expense)}
                icon="expense"
            />
            <IndicatorCard
                title="Resultado"
                value={money(net)}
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
        <section className={styles.card}><h2>Evolução mensal — entradas e despesas</h2><p><span className={styles.incomeKey}/> Entradas · <span className={styles.expenseKey}/> Despesas</p>
        <div className={styles.scroll}><div className={styles.chart} role="img" aria-label="Barras agrupadas de entradas e despesas, escala comum a partir de zero. Dados na tabela seguinte."><div className={styles.axis}>{[4,3,2,1,0].map(n=><span key={n}>{money(maximum*BigInt(n)/BigInt(4))}</span>)}</div><div className={styles.groups}>{months.map(m=><div key={m.period} className={styles.group}><div className={styles.bars}><div className={styles.income} title={'Entradas: '+money(m.incomeInCents)} style={{height:Math.max(0,Number(m.incomeInCents)/Number(maximum)*100)+'%'}}/><div className={styles.expense} title={'Despesas: '+money(m.expenseInCents)} style={{height:Math.max(0,Number(m.expenseInCents)/Number(maximum)*100)+'%'}}/></div><small>{monthLabel(m.period)}</small></div>)}</div></div></div></section>
        <section className={styles.card}><header className={styles.header}><h2>Dados do período</h2><ExportControls kind="monthly" initial={range.lastPeriod} category={category}/></header><div className={styles.scroll}><table><thead><tr><th>Mês</th><th>Entradas</th><th>Despesas</th><th>Resultado</th></tr></thead><tbody>{months.map(m=><tr key={m.period}><td>{monthLabel(m.period)}</td><td>{money(m.incomeInCents)}</td><td>{money(m.expenseInCents)}</td><td>{money(m.netInCents)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><td>{money(income)}</td><td>{money(expense)}</td><td>{money(net)}</td></tr></tfoot></table></div></section>
        <div className={styles.panels}><section className={styles.card}><h2>Comparativo anual</h2><p>Escopo: {now.getUTCFullYear()-1} e {now.getUTCFullYear()}, todas as categorias, independente do filtro principal.</p><ExportControls kind="annual" initial={String(now.getUTCFullYear())}/><div className={styles.scroll}><table><thead><tr><th>Ano</th><th>Entradas</th><th>Despesas</th><th>Resultado</th></tr></thead><tbody>{annual.map(a=><tr key={a.year}><td>{a.year}</td><td>{money(a.incomeInCents)}</td><td>{money(a.expenseInCents)}</td><td>{money(a.netInCents)}</td></tr>)}</tbody></table></div></section>
        <section className={styles.card}><h2>Despesas por categoria</h2><p>Competência: {monthLabel(period)} · todas as categorias</p><p>Total categorizado: <strong>{money(breakdown.totalInCents)}</strong></p>{breakdown.categories.length===0&&<p>Nenhum gasto categorizado registrado.</p>}{breakdown.categories.map(c=>{const share=Number(c.spentInCents)/Number(breakdown.totalInCents)*100;return <div key={c.categoryId} className={styles.category}><p>{c.name} · {money(c.spentInCents)} · {share.toLocaleString('pt-BR',{maximumFractionDigits:2})}%</p><progress max={100} value={share} aria-label={'Participação de '+c.name}/></div>})}<p>Despesas totais da competência: {money(currentMonth[0].expenseInCents)}.</p>{difference>BigInt(0)?<p>{money(difference)} fora da distribuição apresentada; a classificação dessa diferença não foi confirmada.</p>:difference<BigInt(0)?<p>A distribuição supera o relatório mensal em {money(-difference)}. Os critérios de apropriação são distintos.</p>:<p>Os totais coincidem neste mês.</p>}</section></div>
    </div></Page>;
}
