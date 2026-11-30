'use client';
import { Card } from '@erikacarvalho/react/Card';
import { Chart } from '@erikacarvalho/react/Chart';
import { formatCurrency } from '@/lib/money';

export function CashflowChart({ income, expenses }: { income: number; expenses: number }) {
    return <Card title="Fluxo de caixa do mês">
        {income === 0 && expenses === 0 ? <p>Nenhuma movimentação registrada neste mês.</p> :
            <Chart config={{ type: 'column' }} data={{ Entradas: [income / 100], Despesas: [expenses / 100] }} />}
        <p>Entradas: {formatCurrency(income)} · Despesas: {formatCurrency(expenses)}</p>
    </Card>;
}
