import Link from 'next/link';
import { Card } from '@/components/ecds-v1/compat';
import { formatCurrency } from '@/lib/money';
import type { DashboardOverview } from '@/modules/dashboard/overview';

type BudgetCategory = DashboardOverview['budgetReport']['categories'][number];

const STATUS_SUFFIX: Partial<Record<BudgetCategory['status'], string>> = {
    OVER_LIMIT: ' · Acima do limite',
    AT_LIMIT: ' · Limite atingido',
    NEAR_LIMIT: ' · Próximo do limite',
};

export function BudgetSummaryCard({ categories }: { categories: BudgetCategory[] }) {
    return (
        <Card padding="lg">
            <h2>Orçamentos deste mês</h2>
            {categories.length === 0 ? (
                <p>Nenhuma categoria cadastrada.</p>
            ) : (
                <ul>
                    {categories.map((category) => (
                        <li key={category.categoryId}>
                            <strong>{category.name}</strong>
                            {': '}
                            {formatCurrency(category.spentInCents)}
                            {' / '}
                            {category.limitInCents === null
                                ? 'Sem limite'
                                : formatCurrency(category.limitInCents)}
                            {STATUS_SUFFIX[category.status]}
                        </li>
                    ))}
                </ul>
            )}
            <Link href="/budgets">Gerenciar limites e categorias</Link>
        </Card>
    );
}
