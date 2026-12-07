import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { manageInvestment } from './actions';
import { InvestmentForm } from '@/components/finance/forms';
import { InvestmentChart } from '@/components/finance/investment-chart';
import { LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { cashflowItem, snapshotItem } from './rows';
import { InvestmentCashflowForm } from '@/components/finance/investment-cashflow-form';
import { summarizeInvestmentPerformance } from '@/modules/investments/performance';
import { calculateInvestmentSimpleReturn } from '@/modules/investments/percentage-return';
import { calculateTimeWeightedReturn } from '@/modules/investments/time-weighted-return';
import { calculateMoneyWeightedReturn } from '@/modules/investments/money-weighted-return';

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requirePageUser } from '@/lib/auth/require-user';
import { PageHeader } from '@/components/page-header';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { formatCurrency } from '@/lib/money';
import { formatNumber } from '@/lib/format';
import styles from './page.module.css';
export const dynamic = 'force-dynamic';
export default async function InvestmentDetail({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ tab?: string }>;
}) {
    const user = await requirePageUser();
    const { id } = await params;
    const investment = await prisma.investment.findFirst({
        where: { id, userId: user.id },
        include: { snapshots: { orderBy: { recordedAt: 'asc' } }, cashflows: { orderBy: { occurredAt: 'asc' } } },
    });
    const tab = (await searchParams).tab ?? 'evolution';
    const action = manageInvestment.bind(null, id);
    if (!investment) notFound();
    const percent = (value: number | null) => (value === null ? '—' : `${formatNumber(value, 2)}%`);
    return (
        <>
            <div className="finance-page">
                <PageHeader
                    back={{ href: '/investments', label: 'Voltar à carteira' }}
                    title={investment.name}
                    description={
                        investment.archivedAt ? 'Arquivado — saldo e histórico preservados na carteira.' : undefined
                    }
                />
                <Card padding="lg">
                    <nav className={styles.tabs} aria-label="Detalhe do investimento">
                        {[
                            ['evolution', 'Evolução'],
                            ['movements', 'Movimentações'],
                            ['valuations', 'Avaliações'],
                            ['edit', 'Editar'],
                            ['archive', investment.archivedAt ? 'Restaurar' : 'Arquivar'],
                        ].map(([key, label]) => (
                            <Link key={key} aria-current={tab === key ? 'page' : undefined} href={'?tab=' + key}>
                                {label}
                            </Link>
                        ))}
                    </nav>
                    {tab === 'evolution' && (
                        <>
                            <InvestmentChart name={investment.name} snapshots={investment.snapshots} />
                        </>
                    )}
                    {tab === 'valuations' && (
                        <>
                            <h3>Histórico e correções</h3>
                            <ul className="valuation-history">
                                <LiveRows
                                    liveKey={LIVE_LISTS.investmentSnapshots(investment.id)}
                                    rows={investment.snapshots.map((snapshot) => snapshotItem(investment.id, snapshot))}
                                />
                            </ul>
                            <h3>Atualizar saldo</h3>
                            <InvestmentForm investmentId={investment.id} />
                        </>
                    )}
                    {tab === 'movements' && (
                        <>
                            <h3>Aportes e resgates</h3>
                            <InvestmentCashflowForm investmentId={investment.id} />
                            <ul className="valuation-history">
                                <LiveRows
                                    liveKey={LIVE_LISTS.investmentCashflows(investment.id)}
                                    rows={investment.cashflows.map(cashflowItem)}
                                />
                            </ul>
                        </>
                    )}
                    {tab === 'evolution' &&
                        (() => {
                            const performance = summarizeInvestmentPerformance(
                                investment.snapshots,
                                investment.cashflows,
                            );
                            const percentageReturn = calculateInvestmentSimpleReturn(
                                investment.snapshots,
                                investment.cashflows,
                            );
                            const twr = calculateTimeWeightedReturn(investment.snapshots, investment.cashflows);
                            const mwr = calculateMoneyWeightedReturn(investment.snapshots, investment.cashflows);
                            return (
                                <div>
                                    <h3>Resultado estimado desde o primeiro saldo</h3>
                                    <IndicatorGrid label="Resultado do investimento">
                                        <IndicatorCard
                                            title="Saldo mais recente"
                                            icon="balance"
                                            value={
                                                performance.currentBalanceInCents === null
                                                    ? '—'
                                                    : formatCurrency(performance.currentBalanceInCents)
                                            }
                                            detail={
                                                performance.currentBalanceInCents === null ? 'Sem avaliação' : undefined
                                            }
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
                                                performance.estimatedGainInCents !== null &&
                                                performance.estimatedGainInCents < BigInt(0)
                                                    ? 'negative'
                                                    : undefined
                                            }
                                            detail={
                                                performance.estimatedGainInCents === null
                                                    ? 'Informe saldos em ao menos duas datas diferentes'
                                                    : undefined
                                            }
                                        />
                                        <IndicatorCard
                                            title="Rentabilidade percentual"
                                            icon="percentage"
                                            value={percent(percentageReturn.percentage)}
                                            detail={percentageReturn.percentage === null ? 'Indisponível' : undefined}
                                        />
                                        <IndicatorCard
                                            title="Rentabilidade TWR"
                                            icon="percentage"
                                            value={percent(twr.percentage)}
                                            detail={
                                                twr.percentage === null
                                                    ? 'Faltam avaliações nas datas dos aportes/resgates ou dados válidos'
                                                    : undefined
                                            }
                                        />
                                        <IndicatorCard
                                            title="Rentabilidade MWR/XIRR anualizada"
                                            icon="percentage"
                                            value={percent(mwr.percentage)}
                                            detail={
                                                mwr.percentage === null
                                                    ? 'Datas, saldos ou fluxo sem solução válida'
                                                    : undefined
                                            }
                                        />
                                    </IndicatorGrid>
                                    <p>
                                        TWR encadeia os retornos entre fluxos externos; MWR considera as datas e valores
                                        dos aportes e resgates. Avaliações são manuais e não representam rentabilidade
                                        garantida.
                                    </p>
                                    {percentageReturn.method === 'UNAVAILABLE_EXTERNAL_CASHFLOWS' && (
                                        <p>
                                            Há aportes ou resgates no período. O percentual exige cálculo por TWR ou
                                            MWR.
                                        </p>
                                    )}
                                    {percentageReturn.method === 'SIMPLE_RETURN' && (
                                        <p>Retorno simples entre avaliações, sem aportes ou resgates no intervalo.</p>
                                    )}
                                </div>
                            );
                        })()}
                    {tab === 'edit' && (
                        <form action={action}>
                            <input type="hidden" name="action" value="edit" />
                            {(
                                [
                                    ['name', 'Nome'],
                                    ['type', 'Tipo'],
                                    ['institution', 'Instituição'],
                                    ['product', 'Produto'],
                                    ['contractedRate', 'Taxa contratada'],
                                ] as const
                            ).map(([key, label]) => (
                                <label key={key}>
                                    {label}
                                    <input
                                        name={key}
                                        defaultValue={investment[key] ?? ''}
                                        required={key === 'name'}
                                        maxLength={120}
                                    />
                                </label>
                            ))}
                            <button type="submit">Salvar alterações</button>
                        </form>
                    )}
                    {tab === 'archive' && (
                        <form action={action}>
                            <p>
                                {investment.archivedAt
                                    ? 'Restaurar este investimento?'
                                    : 'Arquivar este investimento? O saldo continuará nos totais e o histórico será preservado.'}
                            </p>
                            <input type="hidden" name="action" value={investment.archivedAt ? 'restore' : 'archive'} />
                            <button type="submit">Confirmar</button>
                        </form>
                    )}
                </Card>
            </div>
        </>
    );
}
