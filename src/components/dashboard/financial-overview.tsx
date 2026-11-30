'use client';

import { Calendar, CreditCard, Wallet } from '@erikacarvalho/react/Icons';
import Link from 'next/link';
import { MetricCard } from './metric-card';
import { formatCurrency } from '@/lib/money';

type FinancialOverviewProps = {
    fixed: number;
    overdue: number;
    count: number;
    transactions: number;
};

export function FinancialOverview({ fixed, overdue, count, transactions }: FinancialOverviewProps) {
    return (
        <section aria-label="Indicadores complementares" className="grid">
            <MetricCard
                title="Despesas fixas deste mês"
                value={formatCurrency(fixed)}
                icon={<Wallet />}
            />
            <MetricCard
                title="Despesas atrasadas"
                value={formatCurrency(overdue)}
                icon={<Calendar />}
            >
                <p>{count} ocorrência(s) pendente(s)</p>
                <Link href="/forecast">Revisar pagamentos</Link>
            </MetricCard>
            <MetricCard
                title="Lançamentos de cartão do mês"
                value={String(transactions)}
                icon={<CreditCard />}
            />
        </section>
    );
}
