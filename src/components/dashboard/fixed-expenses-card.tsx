import { Card } from '@/components/ecds-v1/compat';
import { formatCurrency } from '@/lib/money';
import type { DashboardOverview } from '@/modules/dashboard/overview';

export function FixedExpensesCard({ fixed }: { fixed: DashboardOverview['fixed'] }) {
    return (
        <Card padding="lg">
            <h2>Despesas fixas do mês</h2>
            {fixed.expenses.length + fixed.cardTransactions.length === 0 ? (
                <p>Nenhuma despesa fixa encontrada para este mês.</p>
            ) : (
                <ul>
                    {fixed.expenses.map((expense) => (
                        <li key={expense.id}>
                            {expense.description}: {formatCurrency(expense.amountInCents)}
                        </li>
                    ))}
                    {fixed.cardTransactions.map((expense) => (
                        <li key={expense.id}>
                            {expense.description} (cartão): {formatCurrency(expense.amountInCents)}
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}
