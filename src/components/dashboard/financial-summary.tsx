'use client';

import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { formatCurrency } from '@/lib/money';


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
                value={formatCurrency(income)}
                icon="income"
            />
            <IndicatorCard
                title="Despesas registradas"
                value={formatCurrency(expenses)}
                icon="expense"
            />
            <IndicatorCard
                title="Saldo do mês"
                value={formatCurrency(balance)}
                icon="balance"
            />
        </IndicatorGrid>
    );
}
