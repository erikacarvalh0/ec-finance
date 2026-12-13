import Link from 'next/link';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { InvestmentPageSize } from '@/components/InvestmentFilters/PageSize';
import { InvestmentFilters } from '@/components/InvestmentFilters';
import { PortfolioProjection } from '@/components/PortfolioProjection';
import { parseProjectionAssumptions } from '@/modules/investments/projection-assumptions';
import { prisma } from '@/lib/prisma';
import { summarizeInvestmentPortfolio } from '@/modules/investments/portfolio';
import { portfolioCharts } from '@/modules/investments/portfolio-charts';
import { PortfolioCharts } from '@/components/PortfolioCharts';

import { NewInvestmentButton } from '@/components/investments/investment-actions';
import { Card } from '@/components/ecds-v1/compat';
import styles from './page.module.css';
import { formatCurrency } from '@/lib/money';
import { LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { investmentRow } from './row-view';
import { investmentRowData, loadPortfolio, matchesInvestmentFilters, type InvestmentsSearchParams } from './rows';
import { currentDate, currentMonthStart } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { PageHeader } from '@/components/page-header';
import { Notice } from '@/components/notice';
import { Pagination } from '@/components/pagination';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';

export const dynamic = 'force-dynamic';

/** The most recent valuation, as the projection editor's default starting balance. */
function latestSnapshot(snapshots: { amountInCents: bigint; recordedAt: Date }[]) {
    const last = snapshots.reduce<(typeof snapshots)[number] | null>(
        (found, snapshot) => (!found || snapshot.recordedAt > found.recordedAt ? snapshot : found),
        null,
    );
    return (
        last && { amountInCents: last.amountInCents.toString(), recordedAt: last.recordedAt.toISOString().slice(0, 10) }
    );
}

export default async function InvestmentsPage({ searchParams }: { searchParams: Promise<InvestmentsSearchParams> }) {
    const user = await requirePageUser();

    const now = new Date();
    const investments = await loadPortfolio(prisma, user.id, now);
    const assumptions = await prisma.investmentProjectionAssumption.findMany({
        where: { userId: user.id },
        select: { investmentId: true, scenario: true, assumptions: true },
    });
    const projectionItems = investments.map((i) => ({
        id: i.id,
        name: i.name,
        assumptions: Object.fromEntries(
            assumptions
                .filter((a) => a.investmentId === i.id)
                .map((a) => [a.scenario, parseProjectionAssumptions(a.assumptions)]),
        ),
        latest: latestSnapshot(i.snapshots),
    }));
    const portfolio = summarizeInvestmentPortfolio(investments);
    const charts = portfolioCharts(investments, now);
    const filters = await searchParams;
    const institutions = [...new Set(investments.flatMap((i) => (i.institution ? [i.institution] : [])))].sort();
    const thisMonth = currentMonthStart(now);
    const start = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 11, 1));
    const visible = investments.filter((i) => matchesInvestmentFilters(i, filters, now));
    const latest = (i: (typeof investments)[number]) =>
        i.snapshots.reduce<(typeof i.snapshots)[number] | null>(
            (a, v) => (!a || v.recordedAt > a.recordedAt ? v : a),
            null,
        );
    visible.sort((a, b) => {
        const av = latest(a),
            bv = latest(b);
        if (filters.sort === 'balance')
            return av && bv
                ? av.amountInCents === bv.amountInCents
                    ? 0
                    : av.amountInCents > bv.amountInCents
                      ? -1
                      : 1
                : av
                  ? -1
                  : bv
                    ? 1
                    : 0;
        if (filters.sort === 'valuation') return (bv?.recordedAt.getTime() ?? 0) - (av?.recordedAt.getTime() ?? 0);
        return a.name.localeCompare(b.name, 'pt-BR');
    });
    const flows = investments.flatMap((i) => i.cashflows).filter((c) => c.occurredAt >= start);
    const sum = (type: string) =>
        flows.filter((c) => c.type === type).reduce((total, c) => total + c.amountInCents, BigInt(0));
    const size = [10, 25, 50].includes(Number(filters.size)) ? Number(filters.size) : 10;
    const pages = Math.max(1, Math.ceil(visible.length / size));
    const page = Math.min(pages, Math.max(1, Math.floor(Number(filters.page) || 1)));
    const href = (p: number) =>
        '/investments?' +
        new URLSearchParams({
            ...(Object.fromEntries(Object.entries(filters).filter(([, v]) => typeof v === 'string')) as Record<
                string,
                string
            >),
            page: String(p),
            size: String(size),
        }).toString();
    return (
        <>
            <div className={`finance-page ${styles.investments}`}>
                <Notice>
                    Esta área ainda está em desenvolvimento. Se encontrar algum problema, mande um email para{' '}
                    <a href="mailto:hello@erikacarvalho.dev?subject=Finance%20-%20Investimentos">
                        hello@erikacarvalho.dev
                    </a>{' '}
                    com o assunto &quot;Finance - Investimentos&quot;. Agradecemos a colaboração e paciência!
                </Notice>
                <PageHeader
                    title="Investimentos"
                    description="Acompanhe sua carteira de investimentos."
                    actions={<NewInvestmentButton institutions={institutions} />}
                />
                <IndicatorGrid label="Indicadores de investimentos">
                    <IndicatorCard
                        title={portfolio.unvaluedCount ? 'Patrimônio parcial' : 'Patrimônio informado'}
                        value={portfolio.valuedCount ? formatCurrency(portfolio.totalInCents) : '—'}
                        icon="investment"
                        highlighted
                    />
                    <IndicatorCard
                        title="Aportes no período"
                        value={formatCurrency(sum('DEPOSIT'))}
                        icon="deposit"
                        detail="Últimos 12 meses"
                    />
                    <IndicatorCard
                        title="Resgates no período"
                        value={formatCurrency(sum('WITHDRAWAL'))}
                        icon="withdrawal"
                        detail="Últimos 12 meses"
                    />
                </IndicatorGrid>
                <PortfolioCharts data={charts} />
                <PortfolioProjection items={projectionItems} today={currentDate(now)} />
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Carteira de investimentos</h2>
                        <span>
                            {visible.length} {visible.length === 1 ? 'investimento' : 'investimentos'}
                        </span>
                    </header>
                    <InvestmentFilters
                        key={JSON.stringify(filters)}
                        filters={filters}
                        institutions={institutions}
                        size={size}
                    />
                    <DataTable label="Carteira de investimentos">
                        <thead>
                            <tr>
                                {[
                                    'Nome / produto',
                                    'Tipo',
                                    'Instituição',
                                    'Último saldo',
                                    'Avaliado em',
                                    'Participação',
                                    'Status',
                                    'Ações',
                                ].map((t) => (
                                    <th
                                        key={t}
                                        scope="col"
                                        data-align={
                                            t === 'Último saldo' || t === 'Participação' || t === 'Ações'
                                                ? 'end'
                                                : undefined
                                        }
                                    >
                                        {t}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <LiveRows
                                liveKey={LIVE_LISTS.investments}
                                rows={visible
                                    .slice((page - 1) * size, page * size)
                                    .map((i) =>
                                        investmentRow(
                                            investmentRowData(i, { totalInCents: portfolio.totalInCents, now }),
                                        ),
                                    )}
                            />
                        </tbody>
                    </DataTable>
                    <footer className={styles['investments__footer']}>
                        <InvestmentPageSize size={size} query={href(page).split('?')[1] ?? ''} />
                        <span>
                            Exibindo {visible.length ? (page - 1) * size + 1 : 0}–
                            {Math.min(page * size, visible.length)} de {visible.length} investimentos
                        </span>
                        <Pagination label="Paginação de investimentos" page={page} pages={pages} href={href} />
                    </footer>
                    {!visible.length &&
                        (investments.length ? (
                            <EmptyState
                                message="Nenhum investimento corresponde aos filtros."
                                action={<Link href="/investments">Limpar filtros</Link>}
                            />
                        ) : (
                            <EmptyState
                                message="Nenhum investimento cadastrado."
                                hint="Cadastre sua primeira caixinha ou outro investimento."
                            />
                        ))}
                </Card>
            </div>
        </>
    );
}
