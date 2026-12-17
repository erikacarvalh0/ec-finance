'use client';

import type { IncomeOverview } from '@/modules/income/overview';
import { DonutChart } from '@/components/DonutChart';
import styles from './index.module.css';
import { formatCurrency } from '@/lib/money';
import { EmptyState } from '@/components/empty-state';
import { useChartFrame } from '@/components/chart-frame';

type Data = IncomeOverview['charts'];
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
const format = (cents: bigint) => formatCurrency(cents);

export function IncomeEvolutionChart({ months }: { months: Data['months'] }) {
    const max = Math.max(1, ...months.map((month) => Number(month.cents) / 100));
    const step = Math.pow(10, Math.floor(Math.log10(max / 4)));
    const ceiling = Math.ceil(max / (4 * step)) * 4 * step;
    const { ref, width, left, axis } = useChartFrame();
    const slot = (width - 10 - left) / Math.max(1, months.length);
    const bar = Math.min(44, slot * 0.66);
    return (
        <article className={styles['income-charts__card']}>
            <h2>Evolução das entradas</h2>
            <svg
                ref={ref}
                viewBox={`0 0 ${width} 240`}
                role="img"
                aria-label="Evolução das receitas registradas nos últimos seis meses"
                className={styles['income-charts__bars']}
            >
                {Array.from({ length: 5 }, (_, index) => {
                    const y = 20 + index * 45;
                    return (
                        <g key={index}>
                            <line x1={left} x2={width - 10} y1={y} y2={y} stroke="#E7ECF2" />
                            <text x={left - 8} y={y + 4} textAnchor="end">
                                {/* ceiling is in reais */ axis(((ceiling * (4 - index)) / 4) * 100)}
                            </text>
                        </g>
                    );
                })}
                {months.map((month, index) => {
                    const height = (Number(month.cents) / 100 / ceiling) * 180;
                    const x = left + index * slot + (slot - bar) / 2;
                    const y = 200 - height;
                    const radius = Math.min(4, height / 2);
                    return (
                        <g key={month.date.toISOString()}>
                            <title>{`${monthLabel.format(month.date)}: ${format(month.cents)}`}</title>
                            <path
                                fill="#19B8AA"
                                d={`M ${x} 200 V ${y + radius} Q ${x} ${y} ${x + radius} ${y} H ${x + bar - radius} Q ${x + bar} ${y} ${x + bar} ${y + radius} V 200 Z`}
                            />
                            <text x={x + bar / 2} y="222" textAnchor="middle">
                                {monthLabel.format(month.date)}
                            </text>
                        </g>
                    );
                })}
            </svg>
            <ul className={styles['income-charts__sr-only']}>
                {months.map((month) => (
                    <li key={month.date.toISOString()}>
                        {monthLabel.format(month.date)}: {format(month.cents)}
                    </li>
                ))}
            </ul>
        </article>
    );
}

export function IncomeDistributionChart({ types, total }: Pick<Data, 'types' | 'total'>) {
    return (
        <article className={styles['income-charts__card']}>
            <h2>Entradas por tipo</h2>
            <DonutChart
                total={format(total)}
                segments={types.map((type) => ({
                    name: type.name,
                    color: type.color,
                    fraction: total > BigInt(0) ? Number(type.cents) / Number(total) : 0,
                }))}
            />
            {total === BigInt(0) && <EmptyState compact message="Nenhuma entrada registrada neste mês." />}
        </article>
    );
}

export function IncomeCharts({ data }: { data: Data }) {
    return (
        <section aria-label="Gráficos de entradas" className={styles['income-charts']}>
            <IncomeEvolutionChart months={data.months} />
            <IncomeDistributionChart types={data.types} total={data.total} />
        </section>
    );
}
