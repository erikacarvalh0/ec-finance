import Link from 'next/link';
import { Calendar } from '@erikacarvalho/react/Icons';
import { Card } from '@/components/ecds-v1/compat';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { formatCurrency } from '@/lib/money';
import { loadFixedExpenses, periodKey, type DashboardScope } from '@/modules/dashboard/queries';
import { previewFixedExpenses } from '@/modules/finance/dashboard-previews';

export async function FixedExpensesSection({ userId, year, month }: DashboardScope) {
    const fixed = await loadFixedExpenses(userId, year, month);
    const fixedPreview = previewFixedExpenses(fixed);
    const monthKey = periodKey(year, month);

    return (
                                <Card padding="lg" className={`${dashboardStyles.card} ${overviewStyles['dashboard-overview__card']} ${overviewStyles[fixedPreview.count ? 'dashboard-overview__preview' : 'dashboard-overview__card--tracking']}`}>
                                    {fixedPreview.count === 0 ? (<><h2>Despesas fixas do mês</h2><div className={overviewStyles['dashboard-overview__empty-state']}>
                                            <span className={overviewStyles['dashboard-overview__empty-icon']} aria-hidden="true"><Calendar /></span>
                                            <p>Nenhuma despesa fixa neste mês.</p>
                                            <Link href="/expenses" className={overviewStyles['dashboard-overview__outline-action']}>Adicionar despesa fixa</Link>
                                        </div>
        </>) : (
                                        <section aria-label="Despesas fixas do mês" className={overviewStyles['preview']}>
                                            <h2>Despesas fixas do mês</h2>
                                            <p>Compromissos recorrentes em um só lugar</p>
                                            <div className={overviewStyles['preview__summary']}>
                                            <div>
                                            <small>Total registrado no mês</small>
                                            <strong>{formatCurrency(fixed.totalInCents)}</strong>
                                            </div>
                                            <small>{fixedPreview.count} {fixedPreview.count === 1 ? 'despesa' : 'despesas'}</small>
                                            </div>
                                            <ul>{fixedPreview.rows.map(row => <li key={row.key}>
                                            <div>
                                            <strong>{row.description}</strong>
                                            </div>
                                            <strong>{formatCurrency(row.amountInCents)}</strong>
                                            </li>)}</ul>
                                            <Link className={overviewStyles['preview__footer']} href={`/expenses?type=FIXED&month=${monthKey}`}>Ver {fixedPreview.count === 1 ? 'a despesa fixa' : 'todas as despesas fixas'} ({fixedPreview.count}) <span aria-hidden="true">→</span>
                                            </Link>
                                        </section>
                                    )}
                                </Card>
    );
}
