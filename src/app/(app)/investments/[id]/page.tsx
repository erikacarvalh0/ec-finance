import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { InvestmentChart } from '@/components/finance/investment-chart';
import { LiveListGate, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { cashflowItem, snapshotItem } from './rows';
import { summarizeInvestmentPerformance } from '@/modules/investments/performance';
import { calculateInvestmentSimpleReturn } from '@/modules/investments/percentage-return';
import { calculateTimeWeightedReturn } from '@/modules/investments/time-weighted-return';
import { calculateMoneyWeightedReturn } from '@/modules/investments/money-weighted-return';
import { notFound } from 'next/navigation';
import { requirePageUser } from '@/lib/auth/require-user';
import { PageHeader } from '@/components/page-header';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { InvestmentDialogButton, InvestmentHeaderActions } from '@/components/investments/investment-actions';
import { formatCurrency } from '@/lib/money';
import { formatNumber } from '@/lib/format';
import kit from '@/components/form-kit/fields.module.css';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export default async function InvestmentDetail({ params }: { params: Promise<{ id: string }> }) {
    const user = await requirePageUser();
    const { id } = await params;
    const investment = await prisma.investment.findFirst({
        where: { id, userId: user.id },
        include: { snapshots: { orderBy: { recordedAt: 'asc' } }, cashflows: { orderBy: { occurredAt: 'asc' } } },
    });
    if (!investment) notFound();

    const percent = (value: number | null) => (value === null ? '—' : `${formatNumber(value, 2)}%`);
    const performance = summarizeInvestmentPerformance(investment.snapshots, investment.cashflows);
    const percentageReturn = calculateInvestmentSimpleReturn(investment.snapshots, investment.cashflows);
    const twr = calculateTimeWeightedReturn(investment.snapshots, investment.cashflows);
    const mwr = calculateMoneyWeightedReturn(investment.snapshots, investment.cashflows);
    const details = [investment.product, investment.institution, investment.type].filter(Boolean).join(' · ');
    const snapshots = [...investment.snapshots].reverse();
    const cashflows = [...investment.cashflows].reverse();
    const summary = {
        id: investment.id,
        name: investment.name,
        type: investment.type,
        institution: investment.institution,
        product: investment.product,
        contractedRate: investment.contractedRate,
        archived: Boolean(investment.archivedAt),
    };

    return (
        <div className={`finance-page ${styles.page}`}>
            <PageHeader
                back={{ href: '/investments', label: 'Voltar à carteira' }}
                title={investment.name}
                description={
                    investment.archivedAt
                        ? `${details ? details + ' · ' : ''}Arquivado: o saldo e o histórico continuam na carteira.`
                        : details || undefined
                }
                actions={<InvestmentHeaderActions investment={summary} />}
            />
            <IndicatorGrid label="Resultado do investimento">
                <IndicatorCard
                    title="Saldo mais recente"
                    icon="balance"
                    highlighted
                    value={
                        performance.currentBalanceInCents === null
                            ? '—'
                            : formatCurrency(performance.currentBalanceInCents)
                    }
                    detail={performance.currentBalanceInCents === null ? 'Sem saldo registrado' : undefined}
                />
                <IndicatorCard
                    title="Ganho ou perda estimado"
                    icon="variation"
                    value={
                        performance.estimatedGainInCents === null
                            ? '—'
                            : formatCurrency(performance.estimatedGainInCents)
                    }
                    tone={
                        performance.estimatedGainInCents !== null && performance.estimatedGainInCents < BigInt(0)
                            ? 'negative'
                            : undefined
                    }
                    detail={
                        performance.estimatedGainInCents === null
                            ? 'Informe saldos em ao menos duas datas diferentes'
                            : 'Desde o primeiro saldo'
                    }
                />
                <IndicatorCard
                    title="Rentabilidade percentual"
                    icon="percentage"
                    value={percent(percentageReturn.percentage)}
                    detail={
                        percentageReturn.method === 'UNAVAILABLE_EXTERNAL_CASHFLOWS'
                            ? 'Há aportes ou resgates: veja TWR e MWR'
                            : percentageReturn.percentage === null
                              ? 'Indisponível'
                              : 'Retorno simples entre saldos'
                    }
                />
                <IndicatorCard
                    title="Rentabilidade TWR"
                    icon="percentage"
                    value={percent(twr.percentage)}
                    detail={twr.percentage === null ? 'Faltam saldos nas datas dos aportes e resgates' : 'Por período'}
                />
                <IndicatorCard
                    title="Rentabilidade MWR/XIRR"
                    icon="percentage"
                    value={percent(mwr.percentage)}
                    detail={mwr.percentage === null ? 'Datas ou valores sem solução válida' : 'Anualizada'}
                />
            </IndicatorGrid>
            <p className={kit.hint}>
                TWR encadeia os retornos entre aportes e resgates; MWR considera as datas e os valores de cada um. Os
                saldos são informados por você e não representam rentabilidade garantida.
            </p>
            <Card padding="lg">
                <header className={styles.sectionHeader}>
                    <h2>Evolução do saldo</h2>
                </header>
                <InvestmentChart name={investment.name} snapshots={investment.snapshots} />
            </Card>
            <div className={styles.tables}>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Saldos registrados</h2>
                    </header>
                    <LiveListGate
                        liveKey={LIVE_LISTS.investmentSnapshots(investment.id)}
                        visible={snapshots.length > 0}
                    >
                        <DataTable label="Saldos registrados">
                            <thead>
                                <tr>
                                    <th scope="col">Data</th>
                                    <th scope="col" data-align="end">
                                        Saldo
                                    </th>
                                    <th scope="col" data-align="end">
                                        Ações
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <LiveRows
                                    liveKey={LIVE_LISTS.investmentSnapshots(investment.id)}
                                    rows={snapshots.map((snapshot) =>
                                        snapshotItem(investment.id, investment.name, snapshot),
                                    )}
                                />
                            </tbody>
                        </DataTable>
                    </LiveListGate>
                    {!snapshots.length && (
                        <EmptyState
                            compact
                            message="Nenhum saldo registrado."
                            action={
                                <InvestmentDialogButton investment={summary} dialog="snapshot">
                                    Atualizar saldo
                                </InvestmentDialogButton>
                            }
                        />
                    )}
                </Card>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Aportes e resgates</h2>
                    </header>
                    <LiveListGate
                        liveKey={LIVE_LISTS.investmentCashflows(investment.id)}
                        visible={cashflows.length > 0}
                    >
                        <DataTable label="Aportes e resgates">
                            <thead>
                                <tr>
                                    <th scope="col">Data</th>
                                    <th scope="col">Tipo</th>
                                    <th scope="col" data-align="end">
                                        Valor
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <LiveRows
                                    liveKey={LIVE_LISTS.investmentCashflows(investment.id)}
                                    rows={cashflows.map(cashflowItem)}
                                />
                            </tbody>
                        </DataTable>
                    </LiveListGate>
                    {!cashflows.length && (
                        <EmptyState
                            compact
                            message="Nenhuma movimentação registrada."
                            action={
                                <InvestmentDialogButton investment={summary} dialog="cashflow">
                                    Registrar movimentação
                                </InvestmentDialogButton>
                            }
                        />
                    )}
                </Card>
            </div>
        </div>
    );
}
