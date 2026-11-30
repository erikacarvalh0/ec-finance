import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { listInvestments } from '@/modules/finance/service';
import { InvestmentForm } from '@/components/finance/forms';
import { InvestmentChart } from '@/components/finance/investment-chart';
import { InvestmentSnapshotEditor } from '@/components/finance/investment-snapshot-editor';
import { InvestmentCashflowForm } from '@/components/finance/investment-cashflow-form';
import { InvestmentPerformance } from '@/components/finance/investment-performance';
import { summarizeInvestmentPortfolio } from '@/modules/investments/portfolio';
import { summarizePortfolioMonthlyHistory } from '@/modules/investments/portfolio-history';
import { formatCurrency } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function InvestmentsPage() {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const investments = await listInvestments(prisma, session.user.id);
    const portfolio = summarizeInvestmentPortfolio(investments);
    const now = new Date();
    const historyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const portfolioHistory = summarizePortfolioMonthlyHistory(
        investments, historyStart.getUTCFullYear(), historyStart.getUTCMonth() + 1, 6,
    );

    return (
        <main className="finance-page">
            <Link href="/">← Voltar ao dashboard</Link>
            <h1>Investimentos</h1>
            <Card padding="lg">
                <h2>Patrimônio investido estimado</h2>
                <p className="metric">{formatCurrency(BigInt(portfolio.totalInCents))}</p>
                <p>{portfolio.valuedCount} investimento(s) com avaliação registrada.</p>
                {portfolio.unvaluedCount > 0 && (
                    <p>{portfolio.unvaluedCount} investimento(s) sem avaliação não entram no total.</p>
                )}
                {portfolio.latestValuationAt && (
                    <p>Última avaliação registrada: {portfolio.latestValuationAt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</p>
                )}
                <p>Estimativa baseada no saldo mais recente de cada investimento. As avaliações podem ter datas diferentes e não são saldos bancários sincronizados.</p>
            </Card>
            <Card padding="lg">
                <h2>Evolução patrimonial estimada</h2>
                <p>Última avaliação disponível até o fim de cada mês. Meses sem nova avaliação reutilizam o último saldo conhecido.</p>
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr><th>Mês</th><th>Patrimônio estimado</th><th>Com avaliação</th><th>Sem avaliação</th></tr>
                        </thead>
                        <tbody>
                            {portfolioHistory.map((month) => (
                                <tr key={month.period}>
                                    <td>{month.period}</td>
                                    <td>{month.valuedCount > 0
                                        ? formatCurrency(BigInt(month.totalInCents))
                                        : 'Sem dados'}</td>
                                    <td>{month.valuedCount}</td>
                                    <td>{month.unvaluedCount}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p>Valores estimados com avaliações manuais; não representam cotações históricas sincronizadas.</p>
            </Card>
            <Card padding="lg">
                <h2>Adicionar investimento</h2>
                <InvestmentForm />
            </Card>
            {investments.length === 0 && (
                <p>Cadastre sua primeira caixinha ou outro investimento.</p>
            )}
            <div className="investment-grid">
                {investments.map((investment) => (
                    <Card key={investment.id} padding="lg">
                        <h2>{investment.name}</h2>
                        <InvestmentChart
                            name={investment.name}
                            snapshots={investment.snapshots}
                        />
                        <h3>Histórico e correções</h3>
                        <ul className="valuation-history">
                            {investment.snapshots.map((snapshot) => (
                                <li key={snapshot.id}>
                                    {snapshot.recordedAt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                    {' — '}
                                    {formatCurrency(BigInt(snapshot.amountInCents))}
                                    <InvestmentSnapshotEditor
                                        investmentId={investment.id}
                                        snapshot={{
                                            id: snapshot.id,
                                            amountInCents: snapshot.amountInCents.toString(),
                                            recordedAt: snapshot.recordedAt.toISOString().slice(0, 10),
                                        }}
                                    />
                                </li>
                            ))}
                        </ul>
                        <h3>Aportes e resgates</h3>
                        <InvestmentCashflowForm investmentId={investment.id} />
                        <ul className="valuation-history">
                            {investment.cashflows.map((cashflow) => (
                                <li key={cashflow.id}>
                                    {cashflow.occurredAt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                    {' — '}
                                    {cashflow.type === 'DEPOSIT' ? 'Aporte' : 'Resgate'}
                                    {': '}
                                    {formatCurrency(BigInt(cashflow.amountInCents))}
                                </li>
                            ))}
                        </ul>
                        <InvestmentPerformance
                            snapshots={investment.snapshots}
                            cashflows={investment.cashflows}
                        />
                        <h3>Atualizar valor</h3>
                        <InvestmentForm investmentId={investment.id} />
                    </Card>
                ))}
            </div>
        </main>
    );
}
