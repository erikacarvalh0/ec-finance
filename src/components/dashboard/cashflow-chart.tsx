'use client';

import type { CSSProperties } from 'react';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import { Card } from '@erikacarvalho/react/Card';
import { Chart } from '@erikacarvalho/react/Chart';
import styles from './cashflow-chart.module.css';
import { formatCurrency } from '@/lib/money';

export function CashflowChart({ income, expenses }: { income: number; expenses: number }) {
    const formattedIncome = formatCurrency(income);
    const formattedExpenses = formatCurrency(expenses);
    const plotStyle = {
        '--cashflow-income-label': JSON.stringify(formattedIncome),
        '--cashflow-expenses-label': JSON.stringify(formattedExpenses),
    } as CSSProperties;

    return (
        <Card
            customClass={`${dashboardStyles.card} ${styles['cashflow-chart']}`}
            title="Fluxo de caixa do mês"
        >
            {income === 0 && expenses === 0 ? (
                <p>Nenhuma movimentação registrada neste mês.</p>
            ) : (
                <div className={styles['cashflow-chart__plot']} style={plotStyle}>
                    <Chart
                        config={{ type: 'column' }}
                        data={{ Entradas: [income / 100], Despesas: [expenses / 100] }}
                    />
                </div>
            )}
            <p className={styles['cashflow-chart__summary']}>
                <span>Entradas: {formattedIncome}</span>
                <span aria-hidden="true"> · </span>
                <span>Despesas: {formattedExpenses}</span>
            </p>
        </Card>
    );
}
