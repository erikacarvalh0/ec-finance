'use client';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { DatePicker } from '@/components/DatePicker';
import { Select, Button } from '@/components/ecds-v1/compat';
import { Accordion } from '@erikacarvalho/react/Accordion';
import { useState } from 'react';
import { projectPortfolio } from '@/modules/investments/projection-engine';
import type { ProjectionAssumptions } from '@/modules/investments/projection-assumptions';
import { ProjectionEditor } from './Editor';
import fields from '@/components/InvestmentFilterFields/index.module.css';
import styles from './index.module.css';
import { formatCurrency } from '@/lib/money';
type Item = { id: string; name: string; assumptions: Partial<Record<string, ProjectionAssumptions | null>> };
const money = (n: number) => formatCurrency(n);
export function PortfolioProjection({ items, today }: { items: Item[]; today: string }) {
    const [data, setData] = useState(items),
        [scenario, setScenario] = useState('BASE'),
        [scope, setScope] = useState('all'),
        [selected, setSelected] = useState<string[]>([]),
        [horizon, setHorizon] = useState('12'),
        [custom, setCustom] = useState(''),
        [editor, setEditor] = useState(false);
    const start = new Date(today + 'T00:00:00Z');
    const month = (n: number) => {
        const d = new Date(start);
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() + n);
        const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        d.setUTCDate(Math.min(start.getUTCDate(), last));
        return d.toISOString().slice(0, 10);
    };
    const end = horizon === 'custom' ? custom : month(Number(horizon));
    const valid = end > today && end <= month(120);
    const dates = valid
        ? [today, ...Array.from({ length: 120 }, (_, i) => month(i + 1)).filter((d) => d < end), end]
        : [];
    const chosen = data.filter((i) => scope === 'all' || selected.includes(i.id));
    const result = valid
        ? projectPortfolio(
              chosen.map((i) => ({ id: i.id, assumptions: i.assumptions[scenario] })),
              today,
              dates,
          )
        : null;
    const points = result?.points ?? [],
        last = points.at(-1);
    const min = Math.min(0, ...points.flatMap((p) => [p.projected, p.baseline])),
        max = Math.max(min + 1, ...points.flatMap((p) => [p.projected, p.baseline]));
    const x = (i: number) => 90 + (i * 620) / Math.max(1, points.length - 1),
        y = (n: number) => 220 - ((n - min) * 190) / (max - min);
    return (
        <section className={styles.panel}>
            <h2>Projeção de ganhos e perdas</h2>
            <div className={`${styles.controls} ${fields.fields}`}>
                <Select
                    name="projection-scope"
                    label="Escopo"
                    value={scope}
                    onValueChange={setScope}
                    options={[
                        { value: 'all', label: 'Carteira inteira' },
                        { value: 'selection', label: 'Selecionar investimentos' },
                    ]}
                />
                <Select
                    name="projection-horizon"
                    label="Horizonte"
                    value={horizon}
                    onValueChange={setHorizon}
                    options={[
                        ...[3, 6, 12, 24].map((n) => ({ value: String(n), label: `${n} meses` })),
                        { value: 'custom', label: 'Data personalizada' },
                    ]}
                />
                <Select
                    name="projection-scenario"
                    label="Cenário"
                    value={scenario}
                    onValueChange={setScenario}
                    options={[
                        { value: 'CONSERVATIVE', label: 'Conservador' },
                        { value: 'BASE', label: 'Base' },
                        { value: 'OPTIMISTIC', label: 'Otimista' },
                    ]}
                />
                <Button type="button" onClick={() => setEditor(true)} disabled={!data.length}>
                    Editar premissas
                </Button>
            </div>
            {scope === 'selection' && (
                <fieldset>
                    <legend>Investimentos incluídos</legend>
                    {data.map((i) => (
                        <label key={i.id}>
                            <input
                                type="checkbox"
                                checked={selected.includes(i.id)}
                                onChange={(e) =>
                                    setSelected((s) =>
                                        e.target.checked ? [...s, i.id] : s.filter((id) => id !== i.id),
                                    )
                                }
                            />
                            {i.name}
                        </label>
                    ))}
                </fieldset>
            )}
            {horizon === 'custom' && (
                <label>
                    Data final
                    <DatePicker
                        type="date"
                        min={month(0)}
                        max={month(120)}
                        value={custom}
                        onChange={(e) => setCustom(e.target.value)}
                    />
                </label>
            )}
            {!valid && <p>Informe uma data futura em até dez anos.</p>}
            {result && (
                <p className={styles.summary}>
                    Projeção de {result.included.length} de {result.total} investimentos. {result.excluded.length}{' '}
                    excluídos por premissas ou condições insuficientes.
                </p>
            )}
            {!!result?.excluded.length && (
                <div className={styles.exclusions}>
                    <Accordion title="Consultar exclusões" hasArrow>
                        <ul>
                            {result.excluded.map((i) => (
                                <li key={i.id}>
                                    {data.find((d) => d.id === i.id)?.name}: {i.reason}
                                </li>
                            ))}
                        </ul>
                    </Accordion>
                </div>
            )}
            {last ? (
                <>
                    <p>
                        {result?.gross
                            ? 'Projeção bruta ou mista (inclui valores brutos)'
                            : 'Projeção com custos e tributos estimados'}
                    </p>
                    <IndicatorGrid label="Indicadores da projeção">
                        <IndicatorCard title="Patrimônio projetado" value={money(last.projected)} icon="investment" />
                        <IndicatorCard title="Aportes previstos" value={money(last.deposits)} icon="deposit" />
                        <IndicatorCard
                            title={last.gain < 0 ? 'Perda estimada' : 'Ganho estimado'}
                            value={(last.gain > 0 ? '+' : '') + money(last.gain)}
                            icon="variation"
                            tone={last.gain < 0 ? 'negative' : undefined}
                        />
                    </IndicatorGrid>
                    <svg
                        viewBox="0 0 740 260"
                        role="img"
                        aria-label="Comparação entre patrimônio projetado e base sem rendimento"
                    >
                        {[0, 1, 2, 3, 4].map((i) => (
                            <g key={i}>
                                <line
                                    x1="90"
                                    x2="710"
                                    y1={y(min + ((max - min) * i) / 4)}
                                    y2={y(min + ((max - min) * i) / 4)}
                                    stroke="currentColor"
                                    opacity=".15"
                                />
                                <text x="84" y={y(min + ((max - min) * i) / 4) + 4} textAnchor="end">
                                    {money(min + ((max - min) * i) / 4)}
                                </text>
                            </g>
                        ))}
                        <polyline
                            points={points.map((p, i) => x(i) + ',' + y(p.baseline)).join(' ')}
                            className={styles.baseline}
                        />
                        <polyline
                            points={points.map((p, i) => x(i) + ',' + y(p.projected)).join(' ')}
                            className={styles.line}
                        />
                        {points.map((p, i) => (
                            <g key={p.date}>
                                {(i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 6) === 0) && (
                                    <text x={x(i)} y="245" textAnchor="middle">
                                        {p.date.slice(0, 7)}
                                    </text>
                                )}
                                <circle cx={x(i)} cy={y(p.projected)} r="4" className={styles.point}>
                                    <title>{`${p.date}: patrimônio ${money(p.projected)}; base ${money(p.baseline)}; ganho/perda ${money(p.gain)}`}</title>
                                </circle>
                            </g>
                        ))}
                    </svg>
                    <p> Linha sólida: patrimônio projetado. Linha tracejada: base sem rendimento.</p>
                    <details>
                        <summary>Consultar valores por data</summary>
                        <div className={styles.scroll}>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Data</th>
                                        <th>Patrimônio</th>
                                        <th>Base sem rendimento</th>
                                        <th>Ganho/perda</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {points.map((p) => (
                                        <tr key={p.date}>
                                            <td>{p.date}</td>
                                            <td>{money(p.projected)}</td>
                                            <td>{money(p.baseline)}</td>
                                            <td>{money(p.gain)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </details>
                </>
            ) : (
                <p>Configure premissas válidas para visualizar a projeção.</p>
            )}
            <p>
                Simulação baseada nas premissas informadas. Os valores podem variar e não representam garantia de
                rentabilidade.
            </p>
            {editor && (
                <ProjectionEditor
                    items={data}
                    scenario={scenario}
                    today={today}
                    onClose={() => setEditor(false)}
                    onSaved={(id, value) =>
                        setData((old) =>
                            old.map((i) =>
                                i.id === id ? { ...i, assumptions: { ...i.assumptions, [scenario]: value } } : i,
                            ),
                        )
                    }
                />
            )}
        </section>
    );
}
