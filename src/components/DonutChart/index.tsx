import styles from './index.module.css';
import { formatPercent } from '@/lib/format';

type Segment = { name: string; color: string; fraction: number };

const RADIUS = 84;

/**
 * One slice as an SVG arc, clockwise from the top. Arcs (not a dashed circle with
 * pathLength) draw the same in every browser, even for a sliver of a percent.
 */
function arcPath(start: number, fraction: number) {
    const point = (at: number) => {
        const angle = at * 2 * Math.PI - Math.PI / 2;
        return `${(100 + RADIUS * Math.cos(angle)).toFixed(3)} ${(100 + RADIUS * Math.sin(angle)).toFixed(3)}`;
    };
    return `M ${point(start)} A ${RADIUS} ${RADIUS} 0 ${fraction > 0.5 ? 1 : 0} 1 ${point(start + fraction)}`;
}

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
                    <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="#E7ECF2" strokeWidth="30" />
                    {slices
                        .filter((slice) => slice.fraction > 0)
                        .map((slice) =>
                            // A whole circle has no arc (start and end meet): draw it as a ring.
                            slice.fraction >= 1 ? (
                                <circle
                                    key={slice.name}
                                    cx="100"
                                    cy="100"
                                    r={RADIUS}
                                    fill="none"
                                    stroke={slice.color}
                                    strokeWidth="30"
                                />
                            ) : (
                                <path
                                    key={slice.name}
                                    d={arcPath(slice.start, slice.fraction)}
                                    fill="none"
                                    stroke={slice.color}
                                    strokeWidth="30"
                                />
                            ),
                        )}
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
