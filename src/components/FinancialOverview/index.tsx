'use client';

import { Calendar, Wallet } from '@erikacarvalho/react/Icons';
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
    count: number;
};

export function FinancialOverview({ balance, fixed, overdue, count }: FinancialOverviewProps) {
    return (
        <section aria-label="Resumo financeiro" className={dashboardStyles.metrics}>
            <MetricCard title="Saldo do mês" value={money.format(balance / 100)} icon={<Wallet />} />
            <MetricCard title="Despesas fixas deste mês" value={money.format(fixed / 100)} icon={<Wallet />} />
            <MetricCard
                title="Despesas atrasadas"
                value={money.format(overdue / 100)}
                icon={<Calendar />}
                footer={<Link className={dashboardStyles.actionLink} href="/forecast">Revisar pagamentos →</Link>}
            >
                <p>{count} {count === 1 ? 'ocorrência pendente' : 'ocorrências pendentes'}</p>
            </MetricCard>
        </section>
    );
}
