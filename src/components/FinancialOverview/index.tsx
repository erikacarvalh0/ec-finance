'use client';

import Link from 'next/link';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';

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
        <IndicatorGrid label="Resumo financeiro">
            <IndicatorCard
                title="Saldo do mês"
                value={money.format(balance / 100)}
                icon="balance"
            />
            <IndicatorCard
                title="Despesas fixas"
                value={money.format(fixed / 100)}
                icon="expense"
            />
            <IndicatorCard
                title="Despesas atrasadas"
                value={money.format(overdue / 100)}
                icon="calendar"
                footer={<Link className={dashboardStyles.actionLink} href="/forecast">Revisar pagamentos →</Link>}
            />
        </IndicatorGrid>
    );
}
