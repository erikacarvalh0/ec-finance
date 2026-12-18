import Link from 'next/link';
import { Card } from '@/components/ecds-v1/compat';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { formatCurrency } from '@/lib/money';
import { loadForecast, monthStart, type DashboardScope } from '@/modules/dashboard/queries';

export async function ForecastSection({ userId, year, month }: DashboardScope) {
    const forecast = await loadForecast(userId, year, month);
    const selectedMonth = monthStart(year, month);

    return (
        <Card
            padding="lg"
            className={`${dashboardStyles.card} ${overviewStyles['dashboard-overview__card']} ${overviewStyles['dashboard-overview__card--forecast']}`}
        >
            <div className={overviewStyles['dashboard-overview__header']}>
                <h2>Previsão dos próximos meses</h2>
                <Link href="/forecast" className={overviewStyles['dashboard-overview__link']}>
                    Ver planejamento →
                </Link>
            </div>
            <p>
                Parcelas e recorrências calculadas a partir dos registros existentes. São previsões, não cobranças
                confirmadas.
            </p>
            <div
                className={`${overviewStyles['dashboard-overview__table-scroll']} scroll-cue`}
                role="region"
                aria-label="Previsão dos próximos meses"
                tabIndex={0}
            >
                <table className={overviewStyles['dashboard-overview__table']} aria-label="Previsão dos próximos meses">
                    <thead>
                        <tr>
                            <th scope="col">Mês</th>
                            <th scope="col">Despesas previstas</th>
                            <th scope="col">Entradas previstas</th>
                            <th scope="col">Saldo projetado</th>
                            <th scope="col">Realizado</th>
                            <th scope="col">Pendente</th>
                        </tr>
                    </thead>
                    <tbody>
                        {forecast.map((month) => {
                            const isCurrentMonth =
                                month.year === year && month.month === selectedMonth.getUTCMonth() + 1;
                            const balanceClass =
                                month.balanceInCents >= BigInt(0)
                                    ? overviewStyles['dashboard-overview__balance--positive']
                                    : overviewStyles['dashboard-overview__balance--negative'];

                            return (
                                <tr
                                    key={`${month.year}-${month.month}`}
                                    className={
                                        isCurrentMonth ? overviewStyles['dashboard-overview__row--current'] : undefined
                                    }
                                >
                                    <td>
                                        {String(month.month).padStart(2, '0')}/{month.year}
                                        {isCurrentMonth && (
                                            <span className={overviewStyles['dashboard-overview__badge']}>Atual</span>
                                        )}
                                    </td>
                                    <td>{formatCurrency(month.expenseTotalInCents)}</td>
                                    <td>{formatCurrency(month.incomeTotalInCents)}</td>
                                    <td className={balanceClass}>{formatCurrency(month.balanceInCents)}</td>
                                    <td>{formatCurrency(month.settledIncomeInCents - month.settledExpenseInCents)}</td>
                                    <td>{formatCurrency(month.pendingIncomeInCents - month.pendingExpenseInCents)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
