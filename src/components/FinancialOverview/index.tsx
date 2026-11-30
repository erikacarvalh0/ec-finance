'use client';

import Link from 'next/link';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import { MetricCard } from '../MetricCard';

const money = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
});

type FinancialOverviewProps = {
    balance: number;
    fixed: number;
    overdue: number;
};

export function FinancialOverview({ balance, fixed, overdue }: FinancialOverviewProps) {
    return (
        <section aria-label="Resumo financeiro" className={dashboardStyles.metrics}>
            <MetricCard
                title="Saldo do mês"
                value={money.format(balance / 100)}
                icon="balance"
            />
            <MetricCard
                title="Despesas fixas"
                value={money.format(fixed / 100)}
                icon="expense"
            />
            <MetricCard
                title="Despesas atrasadas"
                value={money.format(overdue / 100)}
                icon="calendar"
                footer={<Link className={dashboardStyles.actionLink} href="/forecast">Revisar pagamentos →</Link>}
            />
        </section>
    );
}
