import Link from 'next/link';
import { Calendar } from '@erikacarvalho/design-system/Icons';
import { Card } from '@/components/ecds-v1/compat';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { formatCurrency } from '@/lib/money';
import { loadFixedExpenses, type DashboardScope } from '@/modules/dashboard/queries';
import { EmptyState } from '@/components/empty-state';

export async function FixedExpensesSection({ userId, year, month }: DashboardScope) {
    const fixedPreview = await loadFixedExpenses(userId, year, month);

    return (
        <Card
            padding="lg"
            className={`${dashboardStyles.card} ${overviewStyles['dashboard-overview__card']} ${overviewStyles['dashboard-overview__card--tracking']} ${fixedPreview.count ? overviewStyles['dashboard-overview__preview'] : ''}`}
        >
            {fixedPreview.count === 0 ? (
                <>
                    <h2>Despesas fixas</h2>
                    <div className={overviewStyles['dashboard-overview__empty-state']}>
                        <span className={overviewStyles['dashboard-overview__empty-icon']} aria-hidden="true">
                            <Calendar />
                        </span>
                        <EmptyState compact message="Nenhuma despesa fixa neste mês." />
                        <Link href="/expenses" className={overviewStyles['dashboard-overview__outline-action']}>
                            Adicionar despesa fixa
                        </Link>
                    </div>
                </>
            ) : (
                <section
                    aria-label="Despesas fixas"
                    className={`${overviewStyles['preview']} ${overviewStyles['preview--scroll']}`}
                >
                    <h2>Despesas fixas</h2>
                    <p>Compromissos recorrentes em um só lugar</p>
                    <div className={overviewStyles['preview__summary']}>
                        <div>
                            <small>Total registrado no mês</small>
                            <strong>{formatCurrency(fixedPreview.totalInCents)}</strong>
                        </div>
                        <small>
                            {fixedPreview.count} {fixedPreview.count === 1 ? 'despesa' : 'despesas'}
                        </small>
                    </div>
                    {/* It scrolls inside the card: reachable by keyboard. */}
                    <ul tabIndex={0} aria-label="Despesas fixas do mês">
                        {fixedPreview.rows.map((row) => (
                            <li key={row.key}>
                                <div>
                                    <strong>{row.description}</strong>
                                </div>
                                <strong>{formatCurrency(row.amountInCents)}</strong>
                            </li>
                        ))}
                    </ul>
                    <Link className={overviewStyles['preview__footer']} href="/expenses">
                        Ver todas as despesas <span aria-hidden="true">→</span>
                    </Link>
                </section>
            )}
        </Card>
    );
}
