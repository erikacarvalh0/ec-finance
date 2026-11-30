'use client';

import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';

const money = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
});

type FinancialSummaryProps = {
    income: number;
    expenses: number;
    balance: number;
};

export function FinancialSummary({ income, expenses, balance }: FinancialSummaryProps) {
    return (
        <IndicatorGrid label="Resumo financeiro">
            <IndicatorCard
                title="Receitas registradas"
                value={money.format(income / 100)}
                icon="income"
            />
            <IndicatorCard
                title="Despesas registradas"
                value={money.format(expenses / 100)}
                icon="expense"
            />
            <IndicatorCard
                title="Saldo do mês"
                value={money.format(balance / 100)}
                icon="balance"
            />
        </IndicatorGrid>
    );
}
