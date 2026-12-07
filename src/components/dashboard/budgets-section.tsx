import Link from 'next/link';
import { Card } from '@/components/ecds-v1/compat';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { formatCurrency } from '@/lib/money';
import { loadBudgetReport, loadCategoryMetadata, type DashboardScope } from '@/modules/dashboard/queries';
import { EmptyState } from '@/components/empty-state';

export async function BudgetsSection({ userId, year, month }: DashboardScope) {
    const [budgetReport, categoryMetadata] = await Promise.all([
        loadBudgetReport(userId, year, month),
        loadCategoryMetadata(userId),
    ]);

    return (
        <Card
            padding="lg"
            className={`${dashboardStyles.card} ${overviewStyles['dashboard-overview__card']} ${overviewStyles['dashboard-overview__card--tracking']}`}
        >
            <h2>Orçamentos deste mês</h2>
            {budgetReport.categories.length === 0 ? (
                <EmptyState compact message="Nenhuma categoria cadastrada." />
            ) : (
                <ul className={overviewStyles['dashboard-overview__budget-list']}>
                    {budgetReport.categories.map((category) => {
                        const metadata = categoryMetadata.find((item) => item.id === category.categoryId);
                        return (
                            <li key={category.categoryId} className={overviewStyles['dashboard-overview__budget-item']}>
                                <span
                                    className={overviewStyles['dashboard-overview__category-icon']}
                                    aria-hidden="true"
                                    style={{
                                        backgroundColor: metadata?.iconBackground ?? '#E5F3EF',
                                        color: metadata?.color ?? '#12786F',
                                    }}
                                >
                                    {metadata?.icon === 'house'
                                        ? '⌂'
                                        : metadata?.icon === 'shopping-cart'
                                          ? '🛒'
                                          : metadata?.icon === 'car-front'
                                            ? '🚗'
                                            : metadata?.icon === 'heart'
                                              ? '♥'
                                              : '▣'}
                                </span>
                                <div className={overviewStyles['dashboard-overview__budget-content']}>
                                    <div className={overviewStyles['dashboard-overview__budget-line']}>
                                        <strong>{category.name}</strong>
                                        <strong className={overviewStyles['dashboard-overview__currency']}>
                                            {formatCurrency(category.spentInCents)}
                                        </strong>
                                    </div>
                                    {category.limitInCents === null ? (
                                        <div className={overviewStyles['dashboard-overview__budget-line']}>
                                            <span className={overviewStyles['dashboard-overview__muted']}>
                                                Sem limite definido
                                            </span>
                                            <Link
                                                href="/budgets"
                                                className={overviewStyles['dashboard-overview__link']}
                                            >
                                                Definir limite
                                            </Link>
                                        </div>
                                    ) : (
                                        <>
                                            <div className={overviewStyles['dashboard-overview__budget-line']}>
                                                <span className={overviewStyles['dashboard-overview__muted']}>
                                                    Limite: {formatCurrency(category.limitInCents)}
                                                </span>
                                                <span className={overviewStyles['dashboard-overview__muted']}>
                                                    {category.percentage}% utilizado
                                                </span>
                                            </div>
                                            <progress
                                                className={overviewStyles['dashboard-overview__progress']}
                                                max={100}
                                                value={Math.min(100, Math.max(0, category.percentage ?? 0))}
                                                aria-label={`Orçamento de ${category.name}`}
                                            />
                                            {category.status === 'OVER_LIMIT' && <span>Acima do limite</span>}
                                            {category.status === 'AT_LIMIT' && <span>Limite atingido</span>}
                                            {category.status === 'NEAR_LIMIT' && <span>Próximo do limite</span>}
                                        </>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
            <Link
                href="/budgets"
                className={`${dashboardStyles.actionLink} ${overviewStyles['dashboard-overview__footer-link']}`}
            >
                Gerenciar limites e categorias →
            </Link>
        </Card>
    );
}
