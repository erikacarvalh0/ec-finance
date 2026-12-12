'use client';
import { useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { DatePicker } from '@/components/DatePicker';
import { Button, Select } from '@/components/ecds-v1/compat';
import { FormField } from '@/components/form-field';
import { centsToReaisInput, reaisInputToCents } from '@/lib/money';
import type { ProjectionAssumptions } from '@/modules/investments/projection-assumptions';
import styles from './index.module.css';

export type ProjectionItem = {
    id: string;
    name: string;
    assumptions: Partial<Record<string, ProjectionAssumptions | null>>;
    /** Latest recorded balance, used as the default starting point. */
    latest?: { amountInCents: string; recordedAt: string } | null;
};
type Issue = { path: (string | number)[]; message: string; code?: string };

const SCENARIOS: Record<string, string> = { BASE: 'Base', CONSERVATIVE: 'Conservador', OPTIMISTIC: 'Otimista' };
const FIELD_LABELS: Record<string, string> = {
    initialBalanceInCents: 'Saldo',
    referenceDate: 'Data de referência',
    expectedRate: 'Taxa',
    periodicity: 'Periodicidade',
    rateKind: 'Modalidade',
    indexer: 'Indexador',
    indexerAnnualRate: 'Hipótese do indexador',
    maturityDate: 'Vencimento',
    reinvestmentAnnualRate: 'Reinvestimento',
    costsAndTaxes: 'Custos e tributos',
    annualCostRate: 'Custo anual',
    gainTaxRate: 'Tributo sobre ganhos',
    flows: 'Movimentações',
};

// The API validates with the same schema. Our own rules already speak Portuguese;
// zod's built-in messages are English, so those become a generic "valor inválido".
function describeIssue({ path, message, code }: Issue) {
    const [field, index] = path;
    const label =
        field === 'flows' && typeof index === 'number'
            ? `Movimentação ${index + 1}`
            : (FIELD_LABELS[String(field)] ?? 'Premissas');
    return `${label}: ${code === 'custom' ? message : 'valor inválido'}`;
}

type Flow = { date: string; type: string; amount: string };

export function ProjectionEditor({
    items,
    scenario,
    today,
    onClose,
    onSaved,
}: {
    items: ProjectionItem[];
    scenario: string;
    today: string;
    onClose: () => void;
    onSaved: (id: string, value: ProjectionAssumptions) => void;
}) {
    const [id, setId] = useState(items[0]?.id ?? '');
    const [busy, setBusy] = useState(false);
    const item = items.find((i) => i.id === id);
    return (
        <AppDialog title="Editar premissas" size="lg" onClose={onClose} busy={busy}>
            <div className={styles.editor}>
                <Select
                    name="projection-investment"
                    label="Investimento"
                    value={id}
                    onValueChange={setId}
                    options={items.map((i) => ({ value: i.id, label: i.name }))}
                    disabled={busy}
                />
                <p>Cenário: {SCENARIOS[scenario] ?? scenario}</p>
                {item && (
                    <Fields
                        key={id + scenario}
                        item={item}
                        scenario={scenario}
                        today={today}
                        onBusy={setBusy}
                        onSaved={onSaved}
                    />
                )}
            </div>
        </AppDialog>
    );
}

function Fields({
    item,
    scenario,
    today,
    onBusy,
    onSaved,
}: {
    item: ProjectionItem;
    scenario: string;
    today: string;
    onBusy: (busy: boolean) => void;
    onSaved: (id: string, value: ProjectionAssumptions) => void;
}) {
    const a = item.assumptions[scenario] ?? null;
    const startingBalance = a?.initialBalanceInCents ?? item.latest?.amountInCents;
    const [kind, setKind] = useState<string>(a?.rateKind ?? 'FIXED'),
        [cost, setCost] = useState<string>(a?.costsAndTaxes ?? 'GROSS'),
        [flows, setFlows] = useState<Flow[]>(
            (a?.flows ?? []).map((f) => ({ date: f.date, type: f.type, amount: centsToReaisInput(f.amountInCents) })),
        ),
        [message, setMessage] = useState(''),
        [pending, setPending] = useState(false);
    const updateFlow = (index: number, change: Partial<Flow>) =>
        setFlows((old) => old.map((flow, j) => (j === index ? { ...flow, ...change } : flow)));

    return (
        <form
            noValidate
            onChange={() => setMessage('')}
            onSubmit={async (e) => {
                e.preventDefault();
                if (pending) return;
                const f = new FormData(e.currentTarget);
                const str = (k: string) => String(f.get(k) ?? '');
                const num = (k: string) => (str(k).trim() ? Number(str(k).replace(',', '.')) : undefined);
                let value;
                try {
                    value = {
                        initialBalanceInCents: reaisInputToCents(str('balance'), {
                            invalid: 'Saldo: informe um valor em reais, com até duas casas decimais.',
                        }),
                        referenceDate: str('reference'),
                        expectedRate: num('rate'),
                        periodicity: kind === 'INDEXED' ? 'ANNUAL' : str('period'),
                        rateKind: kind,
                        indexer: kind === 'INDEXED' ? str('indexer') : undefined,
                        indexerAnnualRate: kind === 'INDEXED' ? num('indexRate') : undefined,
                        maturityDate: str('maturity') || null,
                        reinvestmentAnnualRate: num('reinvest') ?? null,
                        costsAndTaxes: cost,
                        annualCostRate: cost === 'EXPLICIT' ? num('cost') : undefined,
                        gainTaxRate: cost === 'EXPLICIT' ? num('tax') : undefined,
                        flows: flows.map((flow, index) => ({
                            date: flow.date,
                            type: flow.type,
                            amountInCents: reaisInputToCents(flow.amount, {
                                invalid: `Movimentação ${index + 1}: informe um valor em reais.`,
                                notPositive: `Movimentação ${index + 1}: informe um valor maior que zero.`,
                            }),
                        })),
                    };
                } catch (error) {
                    setMessage(error instanceof Error ? error.message : 'Premissas inválidas.');
                    return;
                }
                setPending(true);
                onBusy(true);
                setMessage('');
                try {
                    const res = await fetch(
                        '/api/investments/' + encodeURIComponent(item.id) + '/projection-assumptions',
                        {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ scenario, assumptions: value }),
                        },
                    );
                    const payload = await res.json().catch(() => null);
                    if (res.status === 400 && Array.isArray(payload?.issues) && payload.issues.length) {
                        setMessage((payload.issues as Issue[]).map(describeIssue).join(' · '));
                        return;
                    }
                    if (!res.ok || !payload?.assumptions) throw new Error();
                    // The parent redraws the projection and closes this dialog.
                    onSaved(item.id, payload.assumptions);
                } catch {
                    setMessage('Não foi possível salvar as premissas.');
                } finally {
                    setPending(false);
                    onBusy(false);
                }
            }}
        >
            <div className={styles.controls}>
                <FormField
                    label="Saldo na data de referência (R$)"
                    hint={!a && item.latest ? 'Último saldo registrado.' : undefined}
                >
                    <input
                        name="balance"
                        inputMode="decimal"
                        placeholder="1000,00"
                        defaultValue={startingBalance ? centsToReaisInput(startingBalance) : ''}
                    />
                </FormField>
                <FormField label="Data de referência">
                    <DatePicker
                        name="reference"
                        type="date"
                        max={today}
                        defaultValue={a?.referenceDate ?? item.latest?.recordedAt ?? today}
                    />
                </FormField>
                <Select
                    name="rateKind"
                    label="Modalidade"
                    value={kind}
                    onValueChange={setKind}
                    options={[
                        { value: 'FIXED', label: 'Fixa' },
                        { value: 'INDEXED', label: 'Indexada' },
                        { value: 'VARIABLE', label: 'Variável' },
                    ]}
                />
                <FormField label={kind === 'INDEXED' ? 'Percentual do indexador (%)' : 'Taxa esperada (%)'}>
                    <input name="rate" inputMode="decimal" defaultValue={a?.expectedRate ?? ''} />
                </FormField>
                {kind === 'INDEXED' ? (
                    <>
                        <FormField label="Indexador">
                            <input name="indexer" placeholder="CDI" defaultValue={a?.indexer ?? ''} />
                        </FormField>
                        <FormField label="Hipótese anual do indexador (%)">
                            <input name="indexRate" inputMode="decimal" defaultValue={a?.indexerAnnualRate ?? ''} />
                        </FormField>
                    </>
                ) : (
                    <Select
                        name="period"
                        label="Periodicidade"
                        defaultValue={a?.periodicity ?? 'ANNUAL'}
                        options={[
                            { value: 'ANNUAL', label: 'Anual' },
                            { value: 'MONTHLY', label: 'Mensal' },
                        ]}
                    />
                )}
                <FormField label="Vencimento">
                    <DatePicker name="maturity" type="date" defaultValue={a?.maturityDate ?? ''} />
                </FormField>
                <FormField label="Reinvestimento anual (%)" hint="Após o vencimento.">
                    <input name="reinvest" inputMode="decimal" defaultValue={a?.reinvestmentAnnualRate ?? ''} />
                </FormField>
                <Select
                    name="costsAndTaxes"
                    label="Custos e tributos"
                    value={cost}
                    onValueChange={setCost}
                    options={[
                        { value: 'GROSS', label: 'Projeção bruta' },
                        { value: 'EXPLICIT', label: 'Estimativa explícita' },
                    ]}
                />
                {cost === 'EXPLICIT' && (
                    <>
                        <FormField label="Custo anual (%)">
                            <input name="cost" inputMode="decimal" defaultValue={a?.annualCostRate ?? ''} />
                        </FormField>
                        <FormField label="Tributo sobre ganhos (%)">
                            <input name="tax" inputMode="decimal" defaultValue={a?.gainTaxRate ?? ''} />
                        </FormField>
                    </>
                )}
            </div>
            <h3>Movimentações futuras</h3>
            {flows.map((flow, i) => (
                <fieldset key={i} className={styles.controls} aria-label={`Movimentação ${i + 1}`}>
                    <FormField label="Data">
                        <DatePicker
                            type="date"
                            value={flow.date}
                            onChange={(e) => updateFlow(i, { date: e.target.value })}
                        />
                    </FormField>
                    <Select
                        name={`flow-${i}-type`}
                        label="Tipo"
                        value={flow.type}
                        onValueChange={(type) => updateFlow(i, { type })}
                        options={[
                            { value: 'DEPOSIT', label: 'Aporte' },
                            { value: 'WITHDRAWAL', label: 'Resgate' },
                        ]}
                    />
                    <FormField label="Valor (R$)">
                        <input
                            inputMode="decimal"
                            value={flow.amount}
                            onChange={(e) => updateFlow(i, { amount: e.target.value })}
                        />
                    </FormField>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setFlows((old) => old.filter((_, j) => j !== i))}
                    >
                        Remover
                    </Button>
                </fieldset>
            ))}
            <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setFlows((old) => [...old, { date: '', type: 'DEPOSIT', amount: '' }])}
            >
                Adicionar movimentação
            </Button>
            <p role="status">{message}</p>
            <Button type="submit" disabled={pending}>
                {pending ? 'Salvando…' : 'Salvar premissas'}
            </Button>
        </form>
    );
}
