'use client';

import { ArrowUp, ArrowDown, Wallet } from '@erikacarvalho/react/Icons';
import { MetricCard } from './metric-card';
import { formatCurrency } from '@/lib/money';

type FinancialSummaryProps = {
    income: number;
    expenses: number;
    balance: number;
};

export function FinancialSummary({ income, expenses, balance }: FinancialSummaryProps) {
    return (
        <section aria-label="Resumo financeiro" className="grid">
            <MetricCard
                title="Receitas registradas"
                value={formatCurrency(income)}
                icon={<ArrowUp />}
            />
            <MetricCard
                title="Despesas registradas"
                value={formatCurrency(expenses)}
                icon={<ArrowDown />}
            />
            <MetricCard
                title="Saldo do mês"
                value={formatCurrency(balance)}
                icon={<Wallet />}
            />
        </section>
    );
}
