import type { Metadata } from 'next';
import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { InvestmentChart } from '@/components/finance/investment-chart';
import { LiveListGate } from '@/components/live-list';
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
import { PagedTable } from '@/components/table-footer/paged-table';
import { EmptyState } from '@/components/empty-state';
import { InvestmentDialogButton, InvestmentHeaderActions } from '@/components/investments/investment-actions';
import { formatCurrency } from '@/lib/money';
import { formatNumber } from '@/lib/format';
import kit from '@/components/form-kit/fields.module.css';
import styles from './page.module.css';

export const metadata: Metadata = { title: 'Detalhes do investimento | Finance' };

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
    // One figure for "how much did it yield": the simple return, or TWR once money went in or out.
    const withFlows = percentageReturn.method === 'UNAVAILABLE_EXTERNAL_CASHFLOWS';
    const rentability = withFlows ? twr.percentage : percentageReturn.percentage;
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
                    title="Rentabilidade"
                    icon="percentage"
                    value={percent(rentability)}
                    detail={
                        rentability !== null
                            ? withFlows
                                ? 'Sem contar aportes e resgates'
                                : 'Desde o primeiro saldo'
                            : withFlows
                              ? 'Registre o saldo nas datas dos aportes e resgates'
                              : 'Informe saldos em ao menos duas datas diferentes'
                    }
                />
            </IndicatorGrid>
            <details className={styles.returns}>
                <summary>Ver detalhes da rentabilidade</summary>
                <DataTable label="Detalhes da rentabilidade">
                    <thead>
                        <tr>
                            <th scope="col">Medida</th>
                            <th scope="col" data-align="end">
                                Valor
                            </th>
                            <th scope="col">O que mostra</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th scope="row">Retorno simples</th>
                            <td data-align="end">{percent(percentageReturn.percentage)}</td>
                            <td>Do primeiro ao último saldo. Só vale sem aportes nem resgates.</td>
                        </tr>
                        <tr>
                            <th scope="row">TWR</th>
                            <td data-align="end">{percent(twr.percentage)}</td>
                            <td>O rendimento do período, sem o efeito dos aportes e resgates.</td>
                        </tr>
                        <tr>
                            <th scope="row">MWR/XIRR</th>
                            <td data-align="end">{percent(mwr.percentage)}</td>
                            <td>Ao ano, considerando quando e quanto você aportou ou resgatou.</td>
                        </tr>
                    </tbody>
                </DataTable>
                <p className={kit.hint}>Os saldos são informados por você e não representam rentabilidade garantida.</p>
            </details>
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
                        <PagedTable
                            label="Saldos registrados"
                            noun="saldos"
                            liveKey={LIVE_LISTS.investmentSnapshots(investment.id)}
                            head={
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
                            }
                            rows={snapshots.map((snapshot) => snapshotItem(investment.id, investment.name, snapshot))}
                        />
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
                        <PagedTable
                            label="Aportes e resgates"
                            noun="movimentações"
                            liveKey={LIVE_LISTS.investmentCashflows(investment.id)}
                            head={
                                <thead>
                                    <tr>
                                        <th scope="col">Data</th>
                                        <th scope="col">Tipo</th>
                                        <th scope="col" data-align="end">
                                            Valor
                                        </th>
                                    </tr>
                                </thead>
                            }
                            rows={cashflows.map(cashflowItem)}
                        />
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
