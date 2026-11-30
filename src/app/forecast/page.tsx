import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { isOccurrenceOverdue } from '@/modules/forecast/overdue';
import { OccurrenceControl } from '@/components/finance/occurrence-control';
import { ForecastScenario } from '@/components/finance/forecast-scenario';
import { formatCurrency } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function ForecastPage() {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const today = new Date();
    const start = new Date(Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth() - 6,
        1,
    ));
    const months = await getUserCashflowForecast(
        prisma,
        session.user.id,
        start,
        12,
    );

    return (
        <main className="finance-page">
            <Link href="/">← Voltar ao dashboard</Link>
            <h1>Planejamento financeiro</h1>
            <p>
                Histórico dos últimos seis meses e planejamento dos próximos seis meses,
                Valores previstos não representam pagamentos ou recebimentos confirmados.
            </p>

            <Card padding="lg">
                <ForecastScenario months={months.map(month => ({
                    period: `${month.year}-${String(month.month).padStart(2, '0')}`,
                    incomeInCents: month.incomeTotalInCents.toString(),
                    expenseInCents: month.expenseTotalInCents.toString(),
                }))} />
            </Card>

            <div className="investment-grid">
                {months.map((month) => (
                    <Card
                        key={`${month.year}-${month.month}`}
                        padding="lg"
                    >
                        <h2>
                            {new Date(Date.UTC(month.year, month.month - 1, 1))
                                .toLocaleDateString('pt-BR', {
                                    month: 'long',
                                    year: 'numeric',
                                    timeZone: 'UTC',
                                })}
                        </h2>
                        <p>Saídas previstas: {formatCurrency(month.expenseTotalInCents)}</p>
                        <p>Entradas previstas: {formatCurrency(month.incomeTotalInCents)}</p>
                        <p>
                            <strong>Saldo projetado: {formatCurrency(month.balanceInCents)}</strong>
                        </p>
                        <p>Pagamentos realizados: {formatCurrency(month.settledExpenseInCents)} · Pendentes: {formatCurrency(month.pendingExpenseInCents)}</p>
                        <p>Recebimentos realizados: {formatCurrency(month.settledIncomeInCents)} · Pendentes: {formatCurrency(month.pendingIncomeInCents)}</p>
                        <h3>Despesas</h3>
                        {month.expenses.length === 0 && <p>Nenhuma despesa prevista.</p>}
                        <ul className="valuation-history">
                            {month.expenses.map((expense) => (
                                <li key={expense.sourceId}>
                                    {expense.description}
                                    {expense.installmentCount > 1 && (
                                        <span>
                                            {' '}({expense.installmentNumber}/{expense.installmentCount})
                                        </span>
                                    )}
                                    {' — '}
                                    {formatCurrency(expense.effectiveAmountInCents)}
                                    {' · '}{expense.status === 'SETTLED' ? 'Pago' : expense.status === 'CANCELED' ? 'Cancelado' : 'Pendente'}
                                    {isOccurrenceOverdue(expense.status, expense.dueDate, new Date()) && (
                                        <strong className="overdue-label"> · Atrasada</strong>
                                    )}
                                    <OccurrenceControl kind="expense" sourceId={expense.sourceId} month={`${month.year}-${String(month.month).padStart(2, '0')}`} initialStatus={expense.status} />
                                </li>
                            ))}
                        </ul>
                        <h3>Entradas</h3>
                        {month.incomes.length === 0 && <p>Nenhuma entrada prevista.</p>}
                        <ul className="valuation-history">
                            {month.incomes.map((income) => (
                                <li key={income.sourceId}>
                                    {income.description} — {formatCurrency(income.effectiveAmountInCents)}
                                    {' · '}{income.status === 'SETTLED' ? 'Recebido' : income.status === 'CANCELED' ? 'Cancelado' : 'Pendente'}
                                    <OccurrenceControl kind="income" sourceId={income.sourceId} month={`${month.year}-${String(month.month).padStart(2, '0')}`} initialStatus={income.status} />
                                </li>
                            ))}
                        </ul>
                    </Card>
                ))}
            </div>
        </main>
    );
}
