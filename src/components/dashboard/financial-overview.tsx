'use client';

import Link from 'next/link';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { formatCurrency } from '@/lib/money';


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
                value={formatCurrency(balance)}
                icon="balance"
            />
            <IndicatorCard
                title="Despesas fixas"
                value={formatCurrency(fixed)}
                icon="expense"
            />
            <IndicatorCard
                title="Despesas atrasadas"
                value={formatCurrency(overdue)}
                icon="calendar"
                footer={<Link className={dashboardStyles.actionLink} href="/forecast">Revisar pagamentos →</Link>}
            />
        </IndicatorGrid>
    );
}
