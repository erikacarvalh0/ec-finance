'use client';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { useState } from 'react';
import { Button, Card, Select } from '@/components/ecds-v1/compat';
import { FilterBar } from '@/components/form-field';
import { PercentInput } from '@/components/form-kit/percent-input';
import { ClientOnly } from '@/components/shared/client-only';
import kit from '@/components/form-kit/fields.module.css';
import { compareCashflowScenarios } from '@/modules/forecast/comparison';
import { formatCurrency } from '@/lib/money';
import styles from './forecast-scenario.module.css';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';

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
const LABELS = ['Entradas (%)', 'Despesas (%)'];
const toNumber = (v: string) => Number(v.trim().replace(',', '.'));
const valid = (v: string) =>
    v.trim() !== '' && Number.isFinite(toNumber(v)) && toNumber(v) >= -100 && toNumber(v) <= 1000;
export function ForecastScenario({ months, history = [] }: { months: Month[]; history?: Month[] }) {
    const [applied, setApplied] = useState(zero),
        [compare, setCompare] = useState(true),
        [appliedCompare, setAppliedCompare] = useState(true),
        [horizon, setHorizon] = useState('6'),
        [accumulated, setAccumulated] = useState(false),
        [dirty, setDirty] = useState(false),
        [error, setError] = useState(''),
        // Remounts the fields to clear them.
        [revision, setRevision] = useState(0);
    const source = months.slice(0, Number(horizon)).map((m) => ({
        period: m.period,
        incomeInCents: BigInt(m.incomeInCents),
        expenseInCents: BigInt(m.expenseInCents),
    }));
    const rows = compareCashflowScenarios(
        source,
        { incomeChangePercent: toNumber(applied[0]), expenseChangePercent: toNumber(applied[1]) },
        { incomeChangePercent: toNumber(applied[2]), expenseChangePercent: toNumber(applied[3]) },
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
    const equal = rows.every((m) => m.differenceInCents === BigInt(0));
    const fields = (scenario: 'A' | 'B', offset: number) => (
        <fieldset className={styles.scenario}>
            <legend>Cenário {scenario}</legend>
            <div className={[kit.fields, kit.two, styles.fields].join(' ')}>
                <ClientOnly>
                    {LABELS.map((label, i) => (
                        <PercentInput
                            key={offset + i}
                            name={'scenario-' + (offset + i)}
                            label={label}
                            defaultValue={applied[offset + i] === '0' ? '' : applied[offset + i]}
                            allowNegative
                        />
                    ))}
                </ClientOnly>
            </div>
        </fieldset>
    );
    const cell = (v: bigint) => (
        <span className={v < BigInt(0) ? styles.negative : undefined}>{formatCurrency(v)}</span>
    );
    const range = source.length
        ? monthLabel(source[0].period) + ' a ' + monthLabel(source[source.length - 1].period)
        : 'Sem previsão';
    return (
        <div className={styles.planning}>
            <PageHeader
                title="Planejamento financeiro"
                description="Projete os próximos meses a partir dos seus registros e simule cenários. Simular não altera seus lançamentos."
            />
            <FilterBar onSubmit={(event) => event.preventDefault()}>
                <Select
                    name="horizon"
                    label="Horizonte da previsão"
                    value={horizon}
                    onValueChange={setHorizon}
                    options={[3, 6, 12, 18]
                        .filter((n) => n <= months.length)
                        .map((n) => ({ value: String(n), label: `${n} meses` }))}
                />
            </FilterBar>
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
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Simulação de cenários</h2>
                    </header>
                    <p className={kit.intro}>
                        Aumente ou reduza as entradas e as despesas previstas, em %, e compare dois cenários.
                    </p>
                    <form
                        key={revision}
                        noValidate
                        onChange={() => {
                            setDirty(true);
                            setError('');
                        }}
                        onSubmit={(e) => {
                            e.preventDefault();
                            const data = new FormData(e.currentTarget);
                            const draft = [0, 1, 2, 3].map(
                                (i) => String(data.get('scenario-' + i) ?? '').trim() || '0',
                            );
                            if (!draft.slice(0, compare ? 4 : 2).every(valid)) {
                                setError('Informe percentuais entre −100 e 1000.');
                                return;
                            }
                            setApplied(compare ? draft : [...draft.slice(0, 2), '0', '0']);
                            setAppliedCompare(compare);
                            setDirty(false);
                        }}
                    >
                        {fields('A', 0)}
                        <label className={styles.toggle}>
                            <input
                                type="checkbox"
                                checked={compare}
                                onChange={(e) => {
                                    setCompare(e.target.checked);
                                    setDirty(true);
                                }}
                            />
                            Comparar com um cenário B
                        </label>
                        {compare && fields('B', 2)}
                        <p className={kit.feedback} role="alert">
                            {error}
                        </p>
                        {dirty && !error && (
                            <p className={kit.hint} role="status">
                                Alterações ainda não simuladas.
                            </p>
                        )}
                        <div className={kit.actions}>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                    setApplied(zero);
                                    setAppliedCompare(compare);
                                    setDirty(false);
                                    setError('');
                                    setRevision((n) => n + 1);
                                }}
                            >
                                Limpar
                            </Button>
                            <Button type="submit">Simular</Button>
                        </div>
                    </form>
                </Card>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <div>
                            <h2>Resultados da simulação</h2>
                            <p className={kit.hint}>{range}</p>
                        </div>
                        <div className={styles.tabs} role="group" aria-label="Exibição dos resultados">
                            <Button
                                size="sm"
                                variant={accumulated ? 'secondary' : 'primary'}
                                aria-pressed={!accumulated}
                                onClick={() => setAccumulated(false)}
                            >
                                Saldo mensal
                            </Button>
                            <Button
                                size="sm"
                                variant={accumulated ? 'primary' : 'secondary'}
                                aria-pressed={accumulated}
                                onClick={() => setAccumulated(true)}
                            >
                                Acumulado no horizonte
                            </Button>
                        </div>
                    </header>
                    <DataTable label="Resultados da simulação" numbers="after-first">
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
                    </DataTable>
                    {appliedCompare && (
                        <p className={kit.hint}>
                            {equal
                                ? 'Os cenários A e B apresentam resultados iguais.'
                                : totals[3] > BigInt(0)
                                  ? 'O cenário B melhora o resultado em ' + formatCurrency(totals[3]) + '.'
                                  : totals[3] < BigInt(0)
                                    ? 'O cenário B piora o resultado em ' + formatCurrency(-totals[3]) + '.'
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
                </Card>
            </div>
            <Card padding="lg">
                <header className={styles.sectionHeader}>
                    <h2>Histórico de referência</h2>
                </header>
                <p className={kit.intro}>Os últimos seis meses registrados, para comparar com a previsão.</p>
                <DataTable label="Histórico de referência" numbers="after-first">
                    <thead>
                        <tr>
                            <th>Mês</th>
                            <th>Entradas</th>
                            <th>Despesas</th>
                            <th>Resultado</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.map((m) => (
                            <tr key={m.period}>
                                <th scope="row">{monthLabel(m.period)}</th>
                                <td>{formatCurrency(BigInt(m.incomeInCents))}</td>
                                <td>{formatCurrency(BigInt(m.expenseInCents))}</td>
                                <td>{cell(BigInt(m.incomeInCents) - BigInt(m.expenseInCents))}</td>
                            </tr>
                        ))}
                    </tbody>
                </DataTable>
            </Card>
            <p className={kit.hint}>
                Previsões usam os registros existentes e não representam pagamentos ou recebimentos confirmados.
            </p>
        </div>
    );
}
