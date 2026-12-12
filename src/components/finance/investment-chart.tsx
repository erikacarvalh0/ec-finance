import { formatCurrency } from '@/lib/money';
import { formatDate, formatMonth } from '@/lib/format';
import { EmptyState } from '@/components/empty-state';
import styles from './investment-chart.module.css';

type Valuation = {
    amountInCents: bigint;
    recordedAt: Date;
    id: string;
};

/** Line chart of an investment's recorded balances, drawn like the portfolio projection. */
export function InvestmentChart({ name, snapshots }: { name: string; snapshots: Valuation[] }) {
    const ordered = [...snapshots].sort((left, right) => left.recordedAt.getTime() - right.recordedAt.getTime());

    if (ordered.length === 0) {
        return <EmptyState compact message="Registre o primeiro saldo para ver a evolução." />;
    }

    const values = ordered.map((item) => Number(item.amountInCents));
    const top = Math.max(...values);
    const floor = Math.min(0, ...values);
    const max = top === floor ? floor + 1 : top;
    const x = (index: number) => (ordered.length === 1 ? 400 : 90 + (index * 620) / (ordered.length - 1));
    const y = (value: number) => 220 - ((value - floor) * 190) / (max - floor);
    const every = Math.ceil(ordered.length / 6);

    return (
        <figure className={styles.chart}>
            <svg viewBox="0 0 740 260" role="img" aria-label={`Evolução do saldo de ${name}`}>
                {[0, 1, 2, 3, 4].map((step) => {
                    const value = floor + ((max - floor) * step) / 4;
                    return (
                        <g key={step}>
                            <line x1="90" x2="710" y1={y(value)} y2={y(value)} className={styles.gridline} />
                            <text x="84" y={y(value) + 4} textAnchor="end">
                                {formatCurrency(Math.round(value))}
                            </text>
                        </g>
                    );
                })}
                {ordered.length > 1 && (
                    <polyline
                        points={ordered.map((_, index) => `${x(index)},${y(values[index])}`).join(' ')}
                        className={styles.line}
                    />
                )}
                {ordered.map((snapshot, index) => (
                    <g key={snapshot.id}>
                        {(index === 0 || index === ordered.length - 1 || index % every === 0) && (
                            <text x={x(index)} y="245" textAnchor="middle">
                                {formatMonth(snapshot.recordedAt.toISOString().slice(0, 7), 'short')}
                            </text>
                        )}
                        <circle cx={x(index)} cy={y(values[index])} r="4" className={styles.point}>
                            <title>{`${formatDate(snapshot.recordedAt)}: ${formatCurrency(snapshot.amountInCents)}`}</title>
                        </circle>
                    </g>
                ))}
            </svg>
        </figure>
    );
}
