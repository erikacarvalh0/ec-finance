import type { summarizeIncomeCharts } from '@/modules/income/charts';
import { DonutChart } from '@/components/DonutChart';
import styles from './index.module.css';
import { formatCurrency } from '@/lib/money';
import { EmptyState } from '@/components/empty-state';

type Data = ReturnType<typeof summarizeIncomeCharts>;
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
const format = (cents: bigint) => formatCurrency(cents);

export function IncomeEvolutionChart({ months }: { months: Data['months'] }) {
    const max = Math.max(1, ...months.map((month) => Number(month.cents) / 100));
    const step = Math.pow(10, Math.floor(Math.log10(max / 4)));
    const ceiling = Math.ceil(max / (4 * step)) * 4 * step;
    return (
        <article className={styles['income-charts__card']}>
            <h2>Evolução das entradas</h2>
            <svg
                viewBox="0 0 520 240"
                role="img"
                aria-label="Evolução das receitas registradas nos últimos seis meses"
                className={styles['income-charts__bars']}
            >
                {Array.from({ length: 5 }, (_, index) => {
                    const y = 20 + index * 45;
                    return (
                        <g key={index}>
                            <line x1="100" x2="510" y1={y} y2={y} stroke="#E7ECF2" />
                            <text x="92" y={y + 4} textAnchor="end">
                                {
                                    /* ceiling is in reais */ formatCurrency(
                                        Math.round(((ceiling * (4 - index)) / 4) * 100),
                                    )
                                }
                            </text>
                        </g>
                    );
                })}
                {months.map((month, index) => {
                    const height = (Number(month.cents) / 100 / ceiling) * 180;
                    const x = 112 + index * 67;
                    const y = 200 - height;
                    const radius = Math.min(4, height / 2);
                    return (
                        <g key={month.date.toISOString()}>
                            <title>{`${monthLabel.format(month.date)}: ${format(month.cents)}`}</title>
                            <path
                                fill="#19B8AA"
                                d={`M ${x} 200 V ${y + radius} Q ${x} ${y} ${x + radius} ${y} H ${x + 44 - radius} Q ${x + 44} ${y} ${x + 44} ${y + radius} V 200 Z`}
                            />
                            <text x={x + 22} y="222" textAnchor="middle">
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
