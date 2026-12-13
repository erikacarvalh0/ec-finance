'use client';
import { useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { Input } from '@erikacarvalho/react/Input';
import { Select } from '@erikacarvalho/react/Select';
import { DatePicker } from '@/components/DatePicker';
import { Button } from '@/components/ecds-v1/compat';
import kit from '@/components/form-kit/fields.module.css';
import { MoneyInput } from '@/components/form-kit/money-input';
import { PercentInput } from '@/components/form-kit/percent-input';
import { reaisInputToCents } from '@/lib/money';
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

type Flow = { key: number; date: string; type: string; amountInCents: string };
let nextFlowKey = 0;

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
            <p className={kit.intro}>
                Premissas do cenário {SCENARIOS[scenario] ?? scenario}, usadas para projetar o investimento.
            </p>
            <div className={[kit.fields, kit.two, styles.editorPick].join(' ')}>
                <Select
                    name="projection-investment"
                    label="Investimento"
                    value={id}
                    onValueChange={setId}
                    options={items.map((i) => ({ value: i.id, label: i.name }))}
                    isDisabled={busy}
                />
            </div>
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
        [flows, setFlows] = useState<Flow[]>(() =>
            (a?.flows ?? []).map((f) => ({
                key: nextFlowKey++,
                date: f.date,
                type: f.type,
                amountInCents: f.amountInCents,
            })),
        ),
        [message, setMessage] = useState(''),
        [pending, setPending] = useState(false);

    return (
        <form
            noValidate
            className={styles.editorForm}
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
                            date: str(`flow-${flow.key}-date`),
                            type: str(`flow-${flow.key}-type`),
                            amountInCents: reaisInputToCents(str(`flow-${flow.key}-amount`), {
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
            <fieldset className={[kit.plain, kit.fields, kit.two].join(' ')} disabled={pending}>
                <div>
                    <MoneyInput
                        name="balance"
                        label="Saldo na referência (R$)"
                        defaultValueInCents={startingBalance}
                        isRequired={false}
                        validate={() => undefined}
                    />
                    {!a && item.latest ? <p className={kit.hint}>Último saldo registrado.</p> : null}
                </div>
                <DatePicker
                    name="reference"
                    label="Data de referência"
                    type="date"
                    max={today}
                    defaultValue={a?.referenceDate ?? item.latest?.recordedAt ?? today}
                />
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
                <PercentInput
                    key={kind === 'INDEXED' ? 'indexed-rate' : 'rate'}
                    name="rate"
                    label={kind === 'INDEXED' ? 'Percentual do indexador (%)' : 'Taxa esperada (%)'}
                    defaultValue={a?.expectedRate}
                    allowNegative
                />
                {kind === 'INDEXED' ? (
                    <>
                        <Input name="indexer" label="Indexador" defaultValue={a?.indexer ?? 'CDI'} />
                        <PercentInput
                            name="indexRate"
                            label="Hipótese anual do indexador (%)"
                            defaultValue={a?.indexerAnnualRate}
                            allowNegative
                        />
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
                <DatePicker name="maturity" label="Vencimento" type="date" defaultValue={a?.maturityDate ?? ''} />
                <div>
                    <PercentInput
                        name="reinvest"
                        label="Reinvestimento anual (%)"
                        defaultValue={a?.reinvestmentAnnualRate}
                        allowNegative
                    />
                    <p className={kit.hint}>Após o vencimento.</p>
                </div>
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
                {cost === 'EXPLICIT' ? (
                    <>
                        <PercentInput name="cost" label="Custo anual (%)" defaultValue={a?.annualCostRate} />
                        <PercentInput name="tax" label="Tributo sobre ganhos (%)" defaultValue={a?.gainTaxRate} />
                    </>
                ) : null}
            </fieldset>
            <section className={styles.editorFlows} aria-labelledby="projection-flows">
                <div className={styles.editorFlowsHeader}>
                    <h3 id="projection-flows">Movimentações futuras</h3>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                            setFlows((old) => [
                                ...old,
                                { key: nextFlowKey++, date: '', type: 'DEPOSIT', amountInCents: '' },
                            ])
                        }
                    >
                        Adicionar movimentação
                    </Button>
                </div>
                {flows.length === 0 ? <p className={kit.hint}>Nenhum aporte ou resgate futuro.</p> : null}
                {flows.map((flow, i) => (
                    <fieldset
                        key={flow.key}
                        className={[kit.plain, kit.fields, styles.editorFlow].join(' ')}
                        aria-label={`Movimentação ${i + 1}`}
                        disabled={pending}
                    >
                        <DatePicker name={`flow-${flow.key}-date`} label="Data" type="date" defaultValue={flow.date} />
                        <Select
                            name={`flow-${flow.key}-type`}
                            label="Tipo"
                            defaultValue={flow.type}
                            options={[
                                { value: 'DEPOSIT', label: 'Aporte' },
                                { value: 'WITHDRAWAL', label: 'Resgate' },
                            ]}
                        />
                        <MoneyInput
                            name={`flow-${flow.key}-amount`}
                            defaultValueInCents={flow.amountInCents}
                            isRequired={false}
                            validate={() => undefined}
                        />
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            aria-label={`Remover movimentação ${i + 1}`}
                            onClick={() => setFlows((old) => old.filter((other) => other.key !== flow.key))}
                        >
                            Remover
                        </Button>
                    </fieldset>
                ))}
            </section>
            <p className={kit.feedback} role="status">
                {message}
            </p>
            <div className={kit.actions}>
                <Button type="submit" disabled={pending}>
                    {pending ? 'Salvando…' : 'Salvar premissas'}
                </Button>
            </div>
        </form>
    );
}
