'use client';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { useState } from 'react';
import { Input, Select, Button } from '@/components/ecds-v1/compat';
import { compareCashflowScenarios } from '@/modules/forecast/comparison';
import { formatCurrency } from '@/lib/money';
import styles from './forecast-scenario.module.css';
import { PageHeader } from '@/components/page-header';

type Month = { period: string; incomeInCents: string; expenseInCents: string };
const monthLabel = (period: string) => {
    const [year, month] = period.split('-');
    return (
        ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][Number(month) - 1] +
        '/' +
        year
    );
};
const zero = ['0', '0', '0', '0'];
const valid = (v: string) => v.trim() !== '' && Number.isInteger(Number(v)) && Number(v) >= -100 && Number(v) <= 1000;
export function ForecastScenario({ months, history = [] }: { months: Month[]; history?: Month[] }) {
    const [draft, setDraft] = useState(zero),
        [applied, setApplied] = useState(zero),
        [compare, setCompare] = useState(true),
        [appliedCompare, setAppliedCompare] = useState(true),
        [horizon, setHorizon] = useState('6'),
        [accumulated, setAccumulated] = useState(false),
        [submitted, setSubmitted] = useState(false);
    const source = months.slice(0, Number(horizon)).map((m) => ({
        period: m.period,
        incomeInCents: BigInt(m.incomeInCents),
        expenseInCents: BigInt(m.expenseInCents),
    }));
    const rows = compareCashflowScenarios(
        source,
        { incomeChangePercent: Number(applied[0]), expenseChangePercent: Number(applied[1]) },
        { incomeChangePercent: Number(applied[2]), expenseChangePercent: Number(applied[3]) },
    );
    const totals = [BigInt(0), BigInt(0), BigInt(0), BigInt(0)];
    const negatives = rows.filter((m) => m.firstBalanceInCents < BigInt(0));
    const display = rows.map((m) => {
        const values = [m.baselineBalanceInCents, m.firstBalanceInCents, m.secondBalanceInCents, m.differenceInCents];
        values.forEach((v, i) => {
            totals[i] += v;
        });
        return { period: m.period, values: accumulated ? [...totals] : values };
    });
    const dirty = compare !== appliedCompare || draft.some((v, i) => (i < 2 || compare) && v !== applied[i]);
    const equal = rows.every((m) => m.differenceInCents === BigInt(0));
    const fields = (offset: number) => (
        <div className={styles.fields}>
            {['Mudança nas entradas', 'Mudança nas despesas'].map((label, i) => {
                const index = offset + i;
                const error = submitted && !valid(draft[index]);
                return (
                    <label key={index} className={styles.field}>
                        {label}
                        <span className={styles.percent}>
                            <Input
                                type="number"
                                step={1}
                                min={-100}
                                max={1000}
                                value={draft[index]}
                                aria-invalid={error}
                                aria-describedby={error ? 'scenario-error-' + index : undefined}
                                onChange={(e) =>
                                    setDraft((old) => old.map((v, j) => (j === index ? e.target.value : v)))
                                }
                            />
                            <span>%</span>
                        </span>
                        {error && (
                            <small id={'scenario-error-' + index} className={styles.negative}>
                                Informe um inteiro entre −100 e 1000.
                            </small>
                        )}
                    </label>
                );
            })}
        </div>
    );
    const cell = (v: bigint) => (
        <span className={v < BigInt(0) ? styles.negative : undefined}>{formatCurrency(v)}</span>
    );
    return (
        <div className={styles.planning}>
            <PageHeader
                title="Planejamento financeiro"
                actions={
                    <label className={styles.field}>
                        Horizonte da previsão
                        <Select
                            name="horizon"
                            aria-label="Horizonte"
                            value={horizon}
                            onValueChange={setHorizon}
                            options={[3, 6, 12, 18]
                                .filter((n) => n <= months.length)
                                .map((n) => ({ value: String(n), label: `${n} meses` }))}
                        />
                        <small>
                            {source.length
                                ? monthLabel(source[0].period) + ' a ' + monthLabel(source[source.length - 1].period)
                                : 'Sem previsão'}
                        </small>
                    </label>
                }
            />
            <IndicatorGrid label="Resumo do horizonte">
                <IndicatorCard
                    title="Saldo projetado"
                    value={formatCurrency(totals[1])}
                    icon="balance"
                    tone={totals[1] < BigInt(0) ? 'negative' : undefined}
                    detail="Soma dos resultados mensais, não saldo bancário"
                />
                <IndicatorCard
                    title="Meses com saldo negativo"
                    value={negatives.length + ' de ' + rows.length}
                    icon="calendar"
                    detail="Cenário A"
                />
                <IndicatorCard
                    title="Impacto do cenário B"
                    value={appliedCompare ? formatCurrency(totals[3]) : '—'}
                    icon="variation"
                    tone={appliedCompare && totals[3] < BigInt(0) ? 'negative' : undefined}
                    detail={appliedCompare ? 'Total B menos total A' : 'Comparação desativada'}
                />
            </IndicatorGrid>
            <div className={styles.layout}>
                <section className={styles.card}>
                    <h2>Simulação de cenários</h2>
                    <form
                        noValidate
                        onSubmit={(e) => {
                            e.preventDefault();
                            setSubmitted(true);
                            if (draft.slice(0, compare ? 4 : 2).every(valid)) {
                                setApplied(compare ? [...draft] : [...draft.slice(0, 2), '0', '0']);
                                setAppliedCompare(compare);
                                setSubmitted(false);
                            }
                        }}
                    >
                        <h3>Cenário A</h3>
                        {fields(0)}
                        <label className={styles.toggle}>
                            <Input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />{' '}
                            Comparar cenário B
                        </label>
                        {compare && (
                            <>
                                <h3>Cenário B</h3>
                                {fields(2)}
                            </>
                        )}
                        <p role="status">{dirty ? 'Alterações não aplicadas' : 'Premissas aplicadas'}</p>
                        <div className={styles.actions}>
                            <Button type="submit">Simular</Button>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                    setDraft(zero);
                                    setApplied(zero);
                                    setAppliedCompare(compare);
                                    setSubmitted(false);
                                }}
                            >
                                Limpar
                            </Button>
                        </div>
                    </form>
                </section>
                <section className={styles.card}>
                    <h2>Resultados da simulação</h2>
                    <div className={styles.tabs}>
                        <Button
                            variant={accumulated ? 'secondary' : 'primary'}
                            aria-pressed={!accumulated}
                            onClick={() => setAccumulated(false)}
                        >
                            Saldo mensal
                        </Button>
                        <Button
                            variant={accumulated ? 'primary' : 'secondary'}
                            aria-pressed={accumulated}
                            onClick={() => setAccumulated(true)}
                        >
                            Acumulado no horizonte
                        </Button>
                    </div>
                    <div className={styles.scroll}>
                        <table>
                            <thead>
                                <tr>
                                    <th>Mês</th>
                                    <th>Base original</th>
                                    <th>Cenário A</th>
                                    {appliedCompare && (
                                        <>
                                            <th>Cenário B</th>
                                            <th>Diferença B − A</th>
                                        </>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {display.map((m) => (
                                    <tr key={m.period}>
                                        <th scope="row">{monthLabel(m.period)}</th>
                                        {m.values.slice(0, appliedCompare ? 4 : 2).map((v, i) => (
                                            <td key={i}>{cell(v)}</td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <th>Total do horizonte</th>
                                    {totals.slice(0, appliedCompare ? 4 : 2).map((v, i) => (
                                        <td key={i}>{cell(v)}</td>
                                    ))}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    {appliedCompare && (
                        <p>
                            {equal
                                ? 'Os cenários A e B apresentam resultados iguais.'
                                : totals[3] > BigInt(0)
                                  ? 'O cenário B melhora o resultado em ' + formatCurrency(totals[3])
                                  : totals[3] < BigInt(0)
                                    ? 'O cenário B piora o resultado em ' + formatCurrency(-totals[3])
                                    : 'Os totais são iguais, mas os resultados mensais diferem.'}
                        </p>
                    )}
                    <div className={styles.alert} role="status">
                        {negatives.length ? (
                            <>
                                <strong>
                                    {negatives.length} de {rows.length} meses com saldo negativo
                                </strong>
                                <p>
                                    Primeiro mês negativo: {monthLabel(negatives[0].period)}. Déficit mensal em{' '}
                                    {negatives.map((m) => monthLabel(m.period)).join(', ')}.
                                </p>
                            </>
                        ) : (
                            <p>Nenhum mês com saldo negativo no cenário A.</p>
                        )}
                    </div>
                </section>
            </div>
            <section>
                <h2>Histórico de referência</h2>
                <div className={styles.history}>
                    {history.map((m) => (
                        <article className={styles['history-card']} key={m.period}>
                            <h3>{monthLabel(m.period)}</h3>
                            <p>Entradas: {formatCurrency(BigInt(m.incomeInCents))}</p>
                            <p>Despesas: {formatCurrency(BigInt(m.expenseInCents))}</p>
                            <strong>Saldo: {cell(BigInt(m.incomeInCents) - BigInt(m.expenseInCents))}</strong>
                        </article>
                    ))}
                </div>
            </section>
            <p>
                Previsões usam os registros existentes e não representam pagamentos ou recebimentos confirmados. Simular
                não altera seus lançamentos.
            </p>
        </div>
    );
}
