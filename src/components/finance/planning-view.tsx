'use client';

import { useState } from 'react';
import { Button, Card, Select } from '@/components/ecds-v1/compat';
import { CashflowChart } from '@/components/cashflow-chart';
import { DataTable } from '@/components/data-table';
import { FilterBar } from '@/components/form-field';
import kit from '@/components/form-kit/fields.module.css';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { Notice } from '@/components/notice';
import { PageHeader } from '@/components/page-header';
import { RowActions } from '@/components/row-actions';
import { StatusBadge } from '@/components/status-badge';
import { formatMonth, formatPercent } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { isSimulating, NO_SIMULATION, simulatePlanning, summarizePlanning } from '@/modules/forecast/planning';
import type { ScenarioSettings } from '@/modules/forecast/scenarios';
import { PlanningMonthDialog, type PlanningEntry } from './planning-month-dialog';
import { PlanningSimulationDialog } from './planning-simulation-dialog';
import styles from './planning-view.module.css';

export type PlanningMonth = {
    /** "YYYY-MM". */
    period: string;
    incomeInCents: string;
    expenseInCents: string;
    balanceInCents: string;
    when: 'past' | 'current' | 'future';
    incomes: PlanningEntry[];
    expenses: PlanningEntry[];
};

const HORIZONS = [3, 6, 12, 18];
const short = (period: string) => formatMonth(period, 'short');
const money = (cents: bigint) => formatCurrency(cents);
const percent = (value: number) => formatPercent(value / 100, { signed: true });
const WHEN_LABELS = { past: 'Registrado', current: 'Mês atual', future: 'Previsão' } as const;
/** Tag colors: green for what happened, blue for the current month, gray for the forecast. */
const WHEN_TONES = { past: 'paid', current: 'imported', future: undefined } as const;

/**
 * Planejamento: how much is left in each of the coming months, with what is
 * already registered. The simulation is a secondary action drawn over it.
 */
export function PlanningView({ months }: { months: PlanningMonth[] }) {
    const [horizon, setHorizon] = useState('6');
    const [simulation, setSimulation] = useState<ScenarioSettings>(NO_SIMULATION);
    const [simulating, setSimulating] = useState(false);
    const [opened, setOpened] = useState<PlanningMonth | null>(null);

    const past = months.filter((month) => month.when === 'past');
    const coming = months.filter((month) => month.when !== 'past');
    const horizonMonths = coming.slice(0, Number(horizon));
    const shown = [...past, ...horizonMonths];
    const cents = (month: PlanningMonth) => ({
        period: month.period,
        incomeInCents: BigInt(month.incomeInCents),
        expenseInCents: BigInt(month.expenseInCents),
        balanceInCents: BigInt(month.balanceInCents),
    });
    const summary = summarizePlanning(horizonMonths.map(cents));
    const active = isSimulating(simulation);
    const simulated = active ? simulatePlanning(horizonMonths.map(cents), simulation) : [];
    const simulatedSummary = summarizePlanning(simulated);
    const simulatedBalance = new Map(simulated.map((month) => [month.period, month.balanceInCents]));
    const range = horizonMonths.length
        ? `${short(horizonMonths[0].period)} a ${short(horizonMonths[horizonMonths.length - 1].period)}`
        : '';
    const simulationText = `Entradas ${percent(simulation.incomeChangePercent)}, despesas ${percent(simulation.expenseChangePercent)}`;
    const balanceCell = (value: bigint) => (
        <span className={value < BigInt(0) ? styles.negative : undefined}>{money(value)}</span>
    );

    return (
        <div className={styles.page}>
            <PageHeader
                title="Planejamento"
                description="Quanto sobra em cada mês, com o que já está cadastrado em Entradas e Despesas."
                actions={
                    <Button type="button" onClick={() => setSimulating(true)}>
                        Simular cenário
                    </Button>
                }
            />
            <FilterBar summary={[`${horizon} meses`]} onSubmit={(event) => event.preventDefault()}>
                <Select
                    name="horizon"
                    label="Próximos meses"
                    value={horizon}
                    onValueChange={setHorizon}
                    options={HORIZONS.filter((n) => n <= coming.length).map((n) => ({
                        value: String(n),
                        label: `${n} meses`,
                    }))}
                />
            </FilterBar>
            <IndicatorGrid label="Resumo dos próximos meses">
                <IndicatorCard
                    title="Sobra no período"
                    value={money(summary.endBalanceInCents)}
                    icon="balance"
                    tone={summary.endBalanceInCents < BigInt(0) ? 'negative' : undefined}
                    detail={`De ${range}`}
                />
                <IndicatorCard
                    title="Mês mais apertado"
                    value={summary.lowest ? money(summary.lowest.balanceInCents) : '—'}
                    icon="calendar"
                    tone={summary.lowest && summary.lowest.balanceInCents < BigInt(0) ? 'negative' : undefined}
                    detail={summary.lowest ? formatMonth(summary.lowest.period) : undefined}
                />
                <IndicatorCard
                    title="Meses no vermelho"
                    value={`${summary.negativePeriods.length} de ${horizonMonths.length}`}
                    icon="expense"
                    tone={summary.negativePeriods.length ? 'negative' : undefined}
                    detail={
                        summary.negativePeriods.length
                            ? summary.negativePeriods.map(short).join(', ')
                            : 'Nenhum mês com saldo negativo'
                    }
                />
                {active && (
                    <IndicatorCard
                        title="Sobra com a simulação"
                        value={money(simulatedSummary.endBalanceInCents)}
                        icon="variation"
                        tone={simulatedSummary.endBalanceInCents < BigInt(0) ? 'negative' : undefined}
                        detail={simulationText}
                    />
                )}
            </IndicatorGrid>
            <Notice tone="info">
                <p>
                    Compras no cartão contam no mês da fatura. As que você importou e marcou como fixas entram aqui como
                    previstas nos próximos meses, e só aparecem em Despesas quando a fatura é importada.
                </p>
            </Notice>
            <CashflowChart
                title="Entradas e despesas por mês"
                label="Barras agrupadas de entradas e despesas: os últimos seis meses e a previsão dos próximos. Dados na tabela seguinte."
                months={shown.map((month) => ({ ...cents(month), projected: month.when === 'future' }))}
            />
            <Card padding="lg">
                <header className={styles.sectionHeader}>
                    <div>
                        <h2>Mês a mês</h2>
                        <p className={kit.hint}>
                            {active
                                ? `Simulação: ${simulationText.toLowerCase()}. Seus lançamentos não mudam.`
                                : 'Abra um mês para ver os lançamentos que formam o saldo.'}
                        </p>
                    </div>
                    {active && (
                        <Button type="button" variant="secondary" onClick={() => setSimulation(NO_SIMULATION)}>
                            Remover simulação
                        </Button>
                    )}
                </header>
                <DataTable label="Saldo mês a mês" cards className={styles.table}>
                    <thead>
                        <tr>
                            <th scope="col">Mês</th>
                            <th scope="col">Situação</th>
                            <th scope="col" data-align="end">
                                Entradas
                            </th>
                            <th scope="col" data-align="end">
                                Despesas
                            </th>
                            <th scope="col" data-align="end">
                                Saldo
                            </th>
                            {active && (
                                <th scope="col" data-align="end">
                                    Saldo simulado
                                </th>
                            )}
                            <th scope="col" className={styles.actions}>
                                Ações
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((month) => {
                            const label = formatMonth(month.period);
                            const simulatedMonth = simulatedBalance.get(month.period);
                            return (
                                <tr
                                    key={month.period}
                                    className={month.when === 'current' ? styles.current : undefined}
                                >
                                    <th scope="row" data-card="title" className={styles.month}>
                                        {label}
                                    </th>
                                    <td data-card="status">
                                        <StatusBadge tone={WHEN_TONES[month.when]}>
                                            {WHEN_LABELS[month.when]}
                                        </StatusBadge>
                                    </td>
                                    <td data-card="start" data-label="Entradas" data-align="end">
                                        {money(BigInt(month.incomeInCents))}
                                    </td>
                                    <td data-card="end" data-label="Despesas" data-align="end">
                                        {money(BigInt(month.expenseInCents))}
                                    </td>
                                    <td data-card="amount" data-label="Saldo" data-align="end">
                                        {balanceCell(BigInt(month.balanceInCents))}
                                    </td>
                                    {active && (
                                        <td data-card="wide" data-label="Saldo simulado" data-align="end">
                                            {simulatedMonth === undefined ? '—' : balanceCell(simulatedMonth)}
                                        </td>
                                    )}
                                    <td data-card="actions" className={styles.actions}>
                                        <RowActions
                                            label={`Ações de ${label}`}
                                            items={[{ label: 'Ver lançamentos', onSelect: () => setOpened(month) }]}
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </DataTable>
            </Card>
            <p className={kit.hint}>
                A sobra é a soma dos saldos dos meses, sem o saldo da sua conta. A previsão usa recorrências, parcelas,
                faturas e despesas fixas já cadastradas; não é um pagamento ou recebimento confirmado.
            </p>
            {simulating && (
                <PlanningSimulationDialog
                    initial={simulation}
                    onClose={() => setSimulating(false)}
                    onSimulate={setSimulation}
                />
            )}
            {opened && <PlanningMonthDialog month={opened} onClose={() => setOpened(null)} />}
        </div>
    );
}
