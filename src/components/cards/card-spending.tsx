import Link from 'next/link';
import { CreditCard } from '@erikacarvalho/design-system/Icons';
import { Card } from '@/components/ecds-v1/compat';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { EmptyState } from '@/components/empty-state';
import { formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import styles from '@/app/(app)/cards/page.module.css';

export type CardSpendingRow = { id: string; name: string; total: bigint; count: number };

const VISIBLE = 5;

/** "Gastos por cartão": the month's invoice of each card, largest first. Same totals as the invoices table. */
export function CardSpending({ rows, month }: { rows: CardSpendingRow[]; month: string }) {
    const sorted = [...rows].sort((a, b) =>
        a.total === b.total ? a.name.localeCompare(b.name, 'pt-BR') : a.total > b.total ? -1 : 1,
    );
    const total = rows.reduce((sum, row) => sum + row.total, BigInt(0));
    const hidden = sorted.length - VISIBLE;

    return (
        <div className={`${overviewStyles['dashboard-overview']} ${styles.spending}`}>
            <Card padding="lg">
                <section aria-label="Gastos por cartão" className={overviewStyles['preview']}>
                    <h2>Gastos por cartão</h2>
                    <p>Faturas de {formatMonth(month)}</p>
                    {sorted.length === 0 ? (
                        <div className={overviewStyles['dashboard-overview__empty-state']}>
                            <span className={overviewStyles['dashboard-overview__empty-icon']} aria-hidden="true">
                                <CreditCard />
                            </span>
                            <EmptyState compact message="Nenhum gasto no cartão neste mês." />
                        </div>
                    ) : (
                        <>
                            <div className={overviewStyles['preview__summary']}>
                                <div>
                                    <small>Total de gastos</small>
                                    <strong>{formatCurrency(total)}</strong>
                                </div>
                                <small>
                                    {rows.length} {rows.length === 1 ? 'cartão' : 'cartões'}
                                </small>
                            </div>
                            <ul>
                                {sorted.slice(0, VISIBLE).map((row) => (
                                    <li key={row.id}>
                                        <div>
                                            <strong>
                                                <Link
                                                    className={styles.rowLink}
                                                    href={`/cards/${encodeURIComponent(row.id)}/invoices/${month}`}
                                                >
                                                    {row.name}
                                                </Link>
                                            </strong>
                                            <small>
                                                {row.count} {row.count === 1 ? 'lançamento' : 'lançamentos'}
                                            </small>
                                        </div>
                                        <strong>{formatCurrency(row.total)}</strong>
                                    </li>
                                ))}
                            </ul>
                            {hidden > 0 && (
                                <small>
                                    Mais {hidden} {hidden === 1 ? 'cartão' : 'cartões'} na tabela de faturas.
                                </small>
                            )}
                        </>
                    )}
                </section>
            </Card>
        </div>
    );
}
