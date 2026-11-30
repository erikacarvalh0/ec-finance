import { Card } from '@/components/ecds-v1/compat';
import { MarkFixedButton } from '@/components/finance/forms';
import { formatCurrency } from '@/lib/money';
import type { DashboardOverview } from '@/modules/dashboard/overview';

type CardTransaction = DashboardOverview['transactions'][number];

export function CardTransactionsCard({ transactions }: { transactions: CardTransaction[] }) {
    return (
        <Card padding="lg">
            <h2>Compras do cartão</h2>
            {transactions.length === 0 ? (
                <p>Nenhuma compra de cartão registrada neste mês.</p>
            ) : (
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Descrição</th>
                                <th>Valor</th>
                                <th>Classificação</th>
                                <th>Ação</th>
                            </tr>
                        </thead>
                        <tbody>
                            {transactions.map((transaction) => (
                                <tr key={transaction.id}>
                                    <td>{transaction.description}</td>
                                    <td>{formatCurrency(transaction.amountInCents)}</td>
                                    <td>{transaction.isFixed ? 'Fixa' : 'Variável'}</td>
                                    <td>
                                        {!transaction.isFixed && (
                                            <MarkFixedButton transactionId={transaction.id} />
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Card>
    );
}
