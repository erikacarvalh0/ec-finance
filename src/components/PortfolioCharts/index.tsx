'use client';
import { DonutChart } from '@/components/DonutChart';
import { Select } from '@/components/ecds-v1/compat';
import { Accordion } from '@erikacarvalho/react/Accordion';
import { DataTable } from '@/components/data-table';
import { useState } from 'react';
import type { portfolioCharts } from '@/modules/investments/portfolio-charts';
import fields from '@/components/InvestmentFilterFields/index.module.css';
import styles from './index.module.css';
import { formatCurrency } from '@/lib/money';
import { formatMonth } from '@/lib/format';
const money = (v: string) => formatCurrency(Number(v));
const label = (p: string) => formatMonth(p, 'short');
export function PortfolioCharts({ data }: { data: ReturnType<typeof portfolioCharts> }) {
    const [period, setPeriod] = useState('6');
    const [group, setGroup] = useState<'types' | 'institutions'>('types');
    const [active, setActive] = useState<number | null>(null);
    const rows = period === 'all' ? data.history : data.history.slice(-Number(period));
    const max = Math.max(1, ...rows.map((r) => Number(r.total)));
    const x = (i: number) => 80 + (i * 520) / Math.max(1, rows.length - 1);
    const y = (v: string) => 220 - (190 * Number(v)) / max;
    const evaluatedMonths = rows.filter((r) => r.known > 0 && r.known > r.carried).length;
    const sufficient = evaluatedMonths >= 2;
    const dist = data[group];
    const colors = ['primary-strong', '7040ab', '315b9a', '856000', 'danger-strong']
        .map((color) => 'var(--finance-color-' + color + ')')
        .concat('var(--grey3)');
    return (
        <section className={styles.grid} aria-label="Gráficos da carteira">
            <article className={styles.panel}>
                <header className={fields.fields}>
                    <h2>Evolução patrimonial</h2>
                    <Select
                        name="portfolio-period"
                        label="Período"
                        value={period}
                        onValueChange={(value) => {
                            setPeriod(value);
                            setActive(null);
                        }}
                        options={[
                            { value: '6', label: '6 meses' },
                            { value: '12', label: '12 meses' },
                            { value: 'all', label: 'Todo o período' },
                        ]}
                    />
                </header>
                {sufficient ? (
                    <>
                        <svg viewBox="0 0 640 260" role="group" aria-label="Evolução patrimonial estimada">
                            {[0, 1, 2, 3, 4].map((i) => (
                                <g key={i}>
                                    <line
                                        x1="80"
                                        x2="600"
                                        y1={220 - i * 47.5}
                                        y2={220 - i * 47.5}
                                        className={styles.gridline}
                                    />
                                    <text x="72" y={224 - i * 47.5} textAnchor="end">
                                        {money(String((max * i) / 4))}
                                    </text>
                                </g>
                            ))}
                            {rows.map((r, i) =>
                                i > 0 && r.known > 0 && rows[i - 1].known > 0 ? (
                                    <line
                                        key={r.period}
                                        x1={x(i - 1)}
                                        x2={x(i)}
                                        y1={y(rows[i - 1].total)}
                                        y2={y(r.total)}
                                        className={styles.line}
                                        strokeDasharray={r.carried || rows[i - 1].carried ? '6 4' : undefined}
                                    />
                                ) : null,
                            )}
                            {rows.map((r, i) => (
                                <g key={r.period}>
                                    {(i === 0 || i === rows.length - 1 || i % Math.ceil(rows.length / 6) === 0) && (
                                        <text x={x(i)} y="245" textAnchor="middle">
                                            {label(r.period)}
                                        </text>
                                    )}
                                    {r.known > 0 && (
                                        <circle
                                            tabIndex={0}
                                            role="button"
                                            aria-label={
                                                label(r.period) +
                                                ': ' +
                                                money(r.total) +
                                                ', ' +
                                                r.known +
                                                ' de ' +
                                                r.eligible +
                                                ' avaliações, ' +
                                                r.carried +
                                                ' reaproveitadas'
                                            }
                                            cx={x(i)}
                                            cy={y(r.total)}
                                            r="5"
                                            className={styles.point}
                                            onFocus={() => setActive(i)}
                                            onMouseEnter={() => setActive(i)}
                                            onClick={() => setActive(i)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setActive(i);
                                                }
                                            }}
                                        >
                                            <title>{`${label(r.period)} · ${money(r.total)} · ${r.known}/${r.eligible} · ${r.carried} reaproveitadas`}</title>
                                        </circle>
                                    )}
                                </g>
                            ))}
                        </svg>
                        {active !== null && rows[active] && (
                            <p role="status">
                                {label(rows[active].period)} · Patrimônio estimado: {money(rows[active].total)} ·{' '}
                                {rows[active].known} de {rows[active].eligible} investimentos com saldo ·{' '}
                                {rows[active].carried} reaproveitados.
                            </p>
                        )}
                    </>
                ) : (
                    <div className={styles['portfolio-charts__empty']}>
                        <strong>{evaluatedMonths === 0 ? 'Nenhum mês avaliado' : '1 mês avaliado'}</strong>
                        <p>
                            Registre avaliações em pelo menos dois meses diferentes para acompanhar a evolução
                            patrimonial.
                        </p>
                    </div>
                )}
                <p className={styles.note}>
                    Valores informados, não cotações em tempo real. Linha tracejada: saldos reaproveitados. Aportes e
                    resgates também alteram o patrimônio.
                </p>
                <div className={styles.coverage}>
                    <Accordion title="Consultar cobertura mensal" hasArrow>
                        <DataTable label="Cobertura mensal" numbers="after-first">
                            <thead>
                                <tr>
                                    <th scope="col">Mês</th>
                                    <th scope="col">Patrimônio estimado</th>
                                    <th scope="col">
                                        Investimentos <br />
                                        com saldo
                                    </th>
                                    <th scope="col">
                                        Saldos <br />
                                        reaproveitados
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...rows].reverse().map((r) => (
                                    <tr key={r.period}>
                                        <td className={styles.month}>{label(r.period)}</td>
                                        <td>{r.known ? money(r.total) : 'Sem dados'}</td>
                                        <td>
                                            {r.known} de {r.eligible}
                                        </td>
                                        <td>{r.carried}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTable>
                    </Accordion>
                </div>
            </article>
            <article className={styles.panel}>
                <header className={fields.fields}>
                    <h2>Distribuição da carteira</h2>
                    <Select
                        name="portfolio-group"
                        label="Agrupar por"
                        value={group}
                        onValueChange={(value) => setGroup(value === 'institutions' ? 'institutions' : 'types')}
                        options={[
                            { value: 'types', label: 'Tipo' },
                            { value: 'institutions', label: 'Instituição' },
                        ]}
                    />
                </header>
                {Number(dist.total) > 0 ? (
                    <>
                        <DonutChart
                            total={money(dist.total)}
                            label="Total conhecido"
                            segments={dist.rows.map((row, index) => ({
                                name: row.name,
                                color: colors[index],
                                fraction: row.percent / 100,
                            }))}
                        />
                    </>
                ) : (
                    <p>Informe saldos positivos para visualizar a distribuição da carteira.</p>
                )}
                <p>
                    Saldos disponíveis para {dist.known} de {dist.count} investimentos. A distribuição considera apenas
                    valores conhecidos.
                </p>
            </article>
        </section>
    );
}
