import type { ReactNode } from 'react';
import { Card } from '@/components/ecds-v1/compat';
import { formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import styles from './index.module.css';

/** "jun.": the year goes on its own line, so many months fit side by side. */
const monthOnly = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

export type CashflowChartMonth = {
    period: string;
    incomeInCents: bigint;
    expenseInCents: bigint;
    /** A future month: drawn lighter, as a projection. */
    projected?: boolean;
};

/**
 * Grouped bars of incomes and expenses per month, on one scale from zero, in
 * the app's card. Relatórios and Planejamento use it. The numbers are always
 * repeated in a table on the page, which the label points to.
 */
export function CashflowChart({
    title,
    label,
    months,
    actions,
}: {
    title: string;
    /** The chart's accessible name: what it shows and where its data is. */
    label: string;
    months: CashflowChartMonth[];
    /** Shown at the right of the title, after the legend. */
    actions?: ReactNode;
}) {
    const maximum = months.reduce((max, item) => {
        const value = item.incomeInCents > item.expenseInCents ? item.incomeInCents : item.expenseInCents;
        return value > max ? value : max;
    }, BigInt(1));
    const height = (cents: bigint) => Math.max(0, (Number(cents) / Number(maximum)) * 100) + '%';
    const hasProjection = months.some((month) => month.projected);

    return (
        <Card padding="lg">
            <header className={styles.header}>
                <h2>{title}</h2>
                <div className={styles.side}>
                    <p className={styles.legend}>
                        <span className={styles.incomeKey} /> Entradas <span className={styles.expenseKey} /> Despesas
                        {hasProjection && (
                            <>
                                {' '}
                                <span className={styles.projectedKey} /> Previsão
                            </>
                        )}
                    </p>
                    {actions}
                </div>
            </header>
            <div className={styles.scroll}>
                <div className={styles.chart} role="img" aria-label={label}>
                    <div className={styles.axis}>
                        {[4, 3, 2, 1, 0].map((n) => (
                            <span key={n}>{formatCurrency((maximum * BigInt(n)) / BigInt(4))}</span>
                        ))}
                    </div>
                    <div className={styles.groups}>
                        {months.map((m) => (
                            <div
                                key={m.period}
                                className={[styles.group, m.projected && styles.projected].filter(Boolean).join(' ')}
                            >
                                <div className={styles.bars}>
                                    <div
                                        className={styles.income}
                                        title={'Entradas: ' + formatCurrency(m.incomeInCents)}
                                        style={{ height: height(m.incomeInCents) }}
                                    />
                                    <div
                                        className={styles.expense}
                                        title={'Despesas: ' + formatCurrency(m.expenseInCents)}
                                        style={{ height: height(m.expenseInCents) }}
                                    />
                                </div>
                                <small
                                    className={m.incomeInCents < m.expenseInCents ? styles.negative : undefined}
                                    title={formatMonth(m.period)}
                                >
                                    <span>{monthOnly.format(new Date(m.period + '-01T00:00:00Z'))}</span>
                                    <span>{m.period.slice(0, 4)}</span>
                                </small>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </Card>
    );
}
