import Link from 'next/link';
import { CreditCard } from '@erikacarvalho/react/Icons';
import { Card } from '@/components/ecds-v1/compat';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { formatCurrency } from '@/lib/money';
import { loadCardPurchases, periodKey, type DashboardScope } from '@/modules/dashboard/queries';

export async function CardPurchasesSection({ userId, year, month }: DashboardScope) {
    const cardPreview = await loadCardPurchases(userId, year, month);
    const monthKey = periodKey(year, month);

    return (
                                <Card padding="lg" className={`${dashboardStyles.card} ${overviewStyles['dashboard-overview__card']} ${overviewStyles[cardPreview.count ? 'dashboard-overview__preview' : 'dashboard-overview__card--tracking']}`}>
                                    {cardPreview.count === 0 ? (<>
                                    <div className={overviewStyles['dashboard-overview__header']}>
                                    <h2>Compras do cartão</h2>
                                    <Link href="/cards" className={overviewStyles['dashboard-overview__link']}>Ver todas →</Link>
                                    </div>
                                    <div className={overviewStyles['dashboard-overview__empty-state']}>
                                            <span className={overviewStyles['dashboard-overview__empty-icon']} aria-hidden="true"><CreditCard /></span>
                                            <p>Nenhuma compra de cartão registrada neste mês.</p>
                                            <Link href="/expenses" className={overviewStyles['dashboard-overview__outline-action']}>Registrar compra</Link>
                                        </div>
        </>) : (
                                        <section aria-label="Compras por cartão" className={overviewStyles['preview']}>
                                            <h2>Compras por cartão</h2>
                                            <p>Acompanhe as compras registradas neste mês</p>
                                            <div className={overviewStyles['preview__summary']}>
                                            <div>
                                            <small>Total de compras</small>
                                            <strong>{formatCurrency(cardPreview.total)}</strong>
                                            </div>
                                            <small>{cardPreview.count} {cardPreview.count === 1 ? 'compra' : 'compras'} · {cardPreview.cardCount} {cardPreview.cardCount === 1 ? 'cartão' : 'cartões'}</small>
                                            </div>
                                            <ul>{cardPreview.rows.map(row => <li key={row.id} className={overviewStyles['preview__card-row']}>
                                            <Link href={`/cards?month=${monthKey}&cardId=${encodeURIComponent(row.id)}`}>
                                            <div>
                                            <strong>{row.name}</strong>
                                            <small>{row.count} {row.count === 1 ? 'compra' : 'compras'} no mês</small>
                                            </div>
                                            <strong>{formatCurrency(row.total)}</strong>
                                            </Link>
                                            </li>)}</ul>
                                            <Link className={overviewStyles['preview__footer']} href={`/cards?month=${monthKey}`}>Ver todos os cartões ({cardPreview.cardCount}) <span aria-hidden="true">→</span>
                                            </Link>
                                        </section>
                                    )}
                                </Card>
    );
}
