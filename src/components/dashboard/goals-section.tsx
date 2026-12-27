import Link from 'next/link';
import { Bookmark } from '@erikacarvalho/design-system/Icons';
import { Card } from '@/components/ecds-v1/compat';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { formatCurrency } from '@/lib/money';
import { loadGoals } from '@/modules/dashboard/queries';
import { EmptyState } from '@/components/empty-state';

/** The goals as they are today: they do not depend on the selected month. */
export async function GoalsSection({ userId }: { userId: string }) {
    const goals = await loadGoals(userId);

    return (
        <Card
            padding="lg"
            className={`${dashboardStyles.card} ${overviewStyles['dashboard-overview__card']} ${overviewStyles[goals.count ? 'dashboard-overview__preview' : 'dashboard-overview__card--tracking']}`}
        >
            {goals.count === 0 ? (
                <>
                    <h2>Metas</h2>
                    <div className={overviewStyles['dashboard-overview__empty-state']}>
                        <span className={overviewStyles['dashboard-overview__empty-icon']} aria-hidden="true">
                            <Bookmark />
                        </span>
                        <EmptyState compact message="Nenhuma meta cadastrada." />
                        <Link href="/goals" className={overviewStyles['dashboard-overview__outline-action']}>
                            Criar meta
                        </Link>
                    </div>
                </>
            ) : (
                <section aria-label="Metas" className={overviewStyles['preview']}>
                    <h2>Metas</h2>
                    <p>Quanto você já reservou para cada uma</p>
                    <div className={overviewStyles['preview__summary']}>
                        <div>
                            <small>Total reservado</small>
                            <strong>{formatCurrency(goals.savedInCents)}</strong>
                        </div>
                        <small>
                            {goals.count} {goals.count === 1 ? 'meta' : 'metas'}
                        </small>
                    </div>
                    <ul>
                        {goals.rows.map((goal) => (
                            <li key={goal.id}>
                                <div>
                                    <strong>{goal.name}</strong>
                                    <small>
                                        {formatCurrency(goal.savedInCents)} de {formatCurrency(goal.targetInCents)}
                                    </small>
                                </div>
                                <strong>{goal.percentage}%</strong>
                                <progress
                                    className={`${overviewStyles['dashboard-overview__progress']} ${overviewStyles['preview__progress']}`}
                                    max={100}
                                    value={goal.percentage}
                                    aria-label={`Progresso da meta ${goal.name}`}
                                />
                            </li>
                        ))}
                    </ul>
                    <Link className={overviewStyles['preview__footer']} href="/goals">
                        Ver {goals.count === 1 ? 'a meta' : 'todas as metas'} ({goals.count}){' '}
                        <span aria-hidden="true">→</span>
                    </Link>
                </section>
            )}
        </Card>
    );
}
