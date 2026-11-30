import Link from 'next/link';
import { Card } from '@/components/ecds-v1/compat';
import { formatCurrency } from '@/lib/money';
import type { DashboardOverview } from '@/modules/dashboard/overview';

type ForecastMonth = DashboardOverview['forecast'][number];

export function ForecastTableCard({ months }: { months: ForecastMonth[] }) {
    return (
        <Card padding="lg">
            <h2>Previsão dos próximos meses</h2>
            <p>
                Parcelas e recorrências calculadas a partir dos registros existentes.
                São previsões, não cobranças confirmadas.
            </p>
            <div className="table-scroll">
                <table>
                    <thead>
                        <tr>
                            <th>Mês</th>
                            <th>Despesas previstas</th>
                            <th>Entradas previstas</th>
                            <th>Saldo projetado</th>
                            <th>Realizado</th>
                            <th>Pendente</th>
                        </tr>
                    </thead>
                    <tbody>
                        {months.map((month) => (
                            <tr key={`${month.year}-${month.month}`}>
                                <td>{String(month.month).padStart(2, '0')}/{month.year}</td>
                                <td>{formatCurrency(month.expenseTotalInCents)}</td>
                                <td>{formatCurrency(month.incomeTotalInCents)}</td>
                                <td>{formatCurrency(month.balanceInCents)}</td>
                                <td>{formatCurrency(month.settledIncomeInCents - month.settledExpenseInCents)}</td>
                                <td>{formatCurrency(month.pendingIncomeInCents - month.pendingExpenseInCents)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Link href="/forecast">Ver detalhes do planejamento</Link>
        </Card>
    );
}
