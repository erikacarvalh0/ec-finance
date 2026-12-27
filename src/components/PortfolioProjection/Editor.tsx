'use client';
import { useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { Form } from '@erikacarvalho/design-system/Form';
import { Input } from '@erikacarvalho/design-system/Input';
import { Select } from '@erikacarvalho/design-system/Select';
import { DatePicker } from '@/components/DatePicker';
import { Button } from '@/components/ecds-v1/compat';
import kit from '@/components/form-kit/fields.module.css';
import type { FormValues } from '@/components/form-kit/form-dialog';
import { MoneyInput } from '@/components/form-kit/money-input';
import { parsePercentInput, PercentInput } from '@/components/form-kit/percent-input';
import { parseReaisToCents, reaisInputToCents } from '@/lib/money';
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

/** The one scenario the page projects. The API still stores assumptions per scenario. */
export const PROJECTION_SCENARIO = 'BASE';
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

// The same limits as the API's schema, shown in each field.
const validateBalance = (value: string) =>
    parseReaisToCents(value) === null ? 'Informe um valor em reais, com até duas casas decimais.' : undefined;
const validateRate = (value: number) =>
    value <= -100 || value > 10000 ? 'Informe um valor maior que -100 e até 10.000.' : undefined;
const validateCost = (value: number) => (value >= 100 ? 'Informe um valor menor que 100.' : undefined);
const validateTax = (value: number) => (value > 100 ? 'Informe um valor até 100.' : undefined);

type Flow = { key: number; date: string; type: string; amountInCents: string };
let nextFlowKey = 0;

export function ProjectionEditor({
    items,
    today,
    onClose,
    onSaved,
}: {
    items: ProjectionItem[];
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
                A taxa esperada e o que mais afeta o investimento daqui em diante, usados para projetá-lo.
            </p>
            <div className={styles.editorPick}>
                <div className={[kit.fields, kit.two].join(' ')}>
                    <Select
                        name="projection-investment"
                        label="Investimento"
                        value={id}
                        onValueChange={setId}
                        options={items.map((i) => ({ value: i.id, label: i.name }))}
                        isDisabled={busy}
                    />
                </div>
            </div>
            {item && <Fields key={id} item={item} today={today} onBusy={setBusy} onSaved={onSaved} />}
        </AppDialog>
    );
}

function Fields({
    item,
    today,
    onBusy,
    onSaved,
}: {
    item: ProjectionItem;
    today: string;
    onBusy: (busy: boolean) => void;
    onSaved: (id: string, value: ProjectionAssumptions) => void;
}) {
    const a = item.assumptions[PROJECTION_SCENARIO] ?? null;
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
        [pending, setPending] = useState(false),
        [reference, setReference] = useState(a?.referenceDate ?? item.latest?.recordedAt ?? today),
        [maturity, setMaturity] = useState(a?.maturityDate ?? '');
    const maturityError =
        maturity && maturity < reference ? 'O vencimento não pode ser anterior à data de referência.' : '';

    async function save(values: FormValues) {
        if (pending) return;
        const str = (k: string) => String(values[k] ?? '');
        const num = (k: string) => parsePercentInput(str(k));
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
            const res = await fetch('/api/investments/' + encodeURIComponent(item.id) + '/projection-assumptions', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scenario: PROJECTION_SCENARIO, assumptions: value }),
            });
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
    }

    return (
        <fieldset className={kit.plain} disabled={pending} onChange={() => setMessage('')}>
            <Form
                customClass={[kit.fields, kit.two].join(' ')}
                handleSubmit={save}
                buttonText={pending ? 'Salvando…' : 'Salvar premissas'}
            >
                <div>
                    <MoneyInput
                        name="balance"
                        label="Saldo na referência"
                        defaultValueInCents={startingBalance}
                        validate={validateBalance}
                    />
                    {!a && item.latest ? <p className={kit.hint}>Último saldo registrado.</p> : <></>}
                </div>
                <DatePicker
                    name="reference"
                    label="Data de referência"
                    type="date"
                    max={today}
                    required
                    defaultValue={reference}
                    onChange={(event) => setReference(event.target.value)}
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
                    isRequired
                    validate={validateRate}
                />
                {kind === 'INDEXED' ? (
                    <>
                        <Input name="indexer" label="Indexador" defaultValue={a?.indexer ?? 'CDI'} isRequired />
                        <PercentInput
                            name="indexRate"
                            label="Hipótese anual do indexador (%)"
                            defaultValue={a?.indexerAnnualRate}
                            allowNegative
                            isRequired
                            validate={validateRate}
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
                <div>
                    <DatePicker
                        name="maturity"
                        label="Vencimento"
                        type="date"
                        defaultValue={maturity}
                        onChange={(event) => setMaturity(event.target.value)}
                        aria-invalid={!!maturityError}
                    />
                    <span className={kit.error} role="alert">
                        {maturityError}
                    </span>
                </div>
                <div>
                    <PercentInput
                        name="reinvest"
                        label="Reinvestimento anual (%)"
                        defaultValue={a?.reinvestmentAnnualRate}
                        allowNegative
                        validate={validateRate}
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
                        <PercentInput
                            name="cost"
                            label="Custo anual (%)"
                            defaultValue={a?.annualCostRate}
                            isRequired
                            validate={validateCost}
                        />
                        <PercentInput
                            name="tax"
                            label="Tributo sobre ganhos (%)"
                            defaultValue={a?.gainTaxRate}
                            isRequired
                            validate={validateTax}
                        />
                    </>
                ) : (
                    <></>
                )}
                <section className={[kit.wide, styles.editorFlows].join(' ')} aria-labelledby="projection-flows">
                    <div className={styles.editorFlowsHeader}>
                        <h3 id="projection-flows">Movimentações futuras</h3>
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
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
                    {flows.length === 0 ? <p className={kit.hint}>Nenhum aporte ou resgate futuro.</p> : <></>}
                    {flows.map((flow, i) => (
                        <fieldset
                            key={flow.key}
                            className={[kit.plain, kit.fields, styles.editorFlow].join(' ')}
                            aria-label={`Movimentação ${i + 1}`}
                        >
                            <div>
                                <DatePicker
                                    name={`flow-${flow.key}-date`}
                                    label="Data"
                                    type="date"
                                    required
                                    defaultValue={flow.date}
                                    onChange={(event) => {
                                        const date = event.target.value;
                                        setFlows((old) =>
                                            old.map((other) => (other.key === flow.key ? { ...other, date } : other)),
                                        );
                                    }}
                                    aria-invalid={!!flow.date && flow.date <= reference}
                                />
                                <span className={kit.error} role="alert">
                                    {flow.date && flow.date <= reference
                                        ? 'Informe uma data depois da referência.'
                                        : ''}
                                </span>
                            </div>
                            <Select
                                name={`flow-${flow.key}-type`}
                                label="Tipo"
                                defaultValue={flow.type}
                                options={[
                                    { value: 'DEPOSIT', label: 'Aporte' },
                                    { value: 'WITHDRAWAL', label: 'Resgate' },
                                ]}
                            />
                            <MoneyInput name={`flow-${flow.key}-amount`} defaultValueInCents={flow.amountInCents} />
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
            </Form>
            <p className={kit.feedback} role="status">
                {message}
            </p>
        </fieldset>
    );
}
