import styles from './index.module.css';
import { formatPercent } from '@/lib/format';

type Segment = { name: string; color: string; fraction: number };

export function DonutChart({
    segments,
    total,
    label = 'Total',
}: {
    segments: Segment[];
    total: string;
    label?: string;
}) {
    const fractions = segments.map((segment) => Math.max(0, Math.min(1, segment.fraction)));
    const slices = segments.map((segment, index) => ({
        ...segment,
        fraction: fractions[index],
        start: fractions.slice(0, index).reduce((sum, fraction) => sum + fraction, 0),
    }));
    return (
        <div className={styles['donut-chart']}>
            <div className={styles['donut-chart__graphic']}>
                <svg viewBox="0 0 200 200" aria-hidden="true">
                    <circle cx="100" cy="100" r="84" fill="none" stroke="#E7ECF2" strokeWidth="30" />
                    {slices
                        .filter((slice) => slice.fraction > 0)
                        .map((slice) => (
                            <circle
                                key={slice.name}
                                cx="100"
                                cy="100"
                                r="84"
                                fill="none"
                                stroke={slice.color}
                                strokeWidth="30"
                                pathLength="100"
                                strokeDasharray={`${slice.fraction * 100} ${(1 - slice.fraction) * 100}`}
                                strokeDashoffset={-slice.start * 100}
                                transform="rotate(-90 100 100)"
                            />
                        ))}
                </svg>
                <div className={styles['donut-chart__center']}>
                    <strong>{total}</strong>
                    <span>{label}</span>
                </div>
            </div>
            <ul className={styles['donut-chart__legend']}>
                {segments.map((segment) => (
                    <li key={segment.name}>
                        <span aria-hidden="true" style={{ backgroundColor: segment.color }} />
                        <span>{segment.name}</span>
                        <strong>{formatPercent(segment.fraction)}</strong>
                    </li>
                ))}
            </ul>
        </div>
    );
}
