'use client';
import { useEffect, useRef, useState } from 'react';
import { DatePicker } from '@/components/DatePicker';
import type { ProjectionAssumptions } from '@/modules/investments/projection-assumptions';
import styles from './index.module.css';
type Item = { id: string; name: string; assumptions: Partial<Record<string, ProjectionAssumptions | null>> };
type Issue = { path: (string | number)[]; message: string };
// Validation happens in the API (same zod schema); its issues are shown as-is.
const formatIssues = (issues: Issue[]) => issues.map((i) => i.path.join('.') + ': ' + i.message).join(' · ');
export function ProjectionEditor({
    items,
    scenario,
    today,
    onClose,
    onSaved,
}: {
    items: Item[];
    scenario: string;
    today: string;
    onClose: () => void;
    onSaved: (id: string, value: ProjectionAssumptions) => void;
}) {
    const [id, setId] = useState(items[0]?.id ?? '');
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        dialog.current?.showModal();
    }, []);
    return (
        <dialog
            ref={dialog}
            className={styles.dialog}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            aria-labelledby="projection-editor-title"
        >
            <header>
                <h2 id="projection-editor-title">Editar premissas</h2>
                <button type="button" onClick={onClose} aria-label="Fechar">
                    ×
                </button>
            </header>
            <label>
                Investimento
                <select value={id} onChange={(e) => setId(e.target.value)}>
                    {items.map((i) => (
                        <option key={i.id} value={i.id}>
                            {i.name}
                        </option>
                    ))}
                </select>
            </label>
            <Fields
                key={id}
                id={id}
                scenario={scenario}
                today={today}
                initial={items.find((i) => i.id === id)?.assumptions[scenario]}
                onSaved={onSaved}
            />
        </dialog>
    );
}
function Fields({
    id,
    scenario,
    today,
    initial,
    onSaved,
}: {
    id: string;
    scenario: string;
    today: string;
    initial: ProjectionAssumptions | null | undefined;
    onSaved: (id: string, value: ProjectionAssumptions) => void;
}) {
    const a = initial ?? null;
    const [kind, setKind] = useState(a?.rateKind ?? 'FIXED'),
        [cost, setCost] = useState(a?.costsAndTaxes ?? 'GROSS'),
        [flows, setFlows] = useState<{ date: string; type: string; amountInCents: string }[]>(a?.flows ?? []),
        [message, setMessage] = useState(''),
        [pending, setPending] = useState(false);
    return (
        <form
            noValidate
            onSubmit={async (e) => {
                e.preventDefault();
                if (pending) return;
                const f = new FormData(e.currentTarget);
                const str = (k: string) => String(f.get(k) ?? '');
                const num = (k: string) => (str(k).trim() ? Number(str(k)) : undefined);
                const value = {
                    initialBalanceInCents: str('balance'),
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
                    flows,
                };
                setPending(true);
                setMessage('');
                try {
                    const res = await fetch('/api/investments/' + encodeURIComponent(id) + '/projection-assumptions', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ scenario, assumptions: value }),
                    });
                    const payload = await res.json().catch(() => null);
                    if (res.status === 400 && Array.isArray(payload?.issues) && payload.issues.length) {
                        setMessage(formatIssues(payload.issues));
                        return;
                    }
                    if (!res.ok || !payload?.assumptions) throw new Error();
                    onSaved(id, payload.assumptions);
                    setMessage('Premissas salvas.');
                } catch {
                    setMessage('Não foi possível salvar as premissas.');
                } finally {
                    setPending(false);
                }
            }}
        >
            <p>
                Cenário:{' '}
                {
                    ({ BASE: 'Base', CONSERVATIVE: 'Conservador', OPTIMISTIC: 'Otimista' } as Record<string, string>)[
                        scenario
                    ]
                }
            </p>
            <div className={styles.controls}>
                <label>
                    Saldo inicial (centavos)
                    <input name="balance" inputMode="numeric" defaultValue={a?.initialBalanceInCents ?? ''} />
                </label>
                <label>
                    Data de referência
                    <DatePicker name="reference" type="date" defaultValue={a?.referenceDate ?? today} />
                </label>
                <label>
                    Modalidade
                    <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                        <option value="FIXED">Fixa</option>
                        <option value="INDEXED">Indexada</option>
                        <option value="VARIABLE">Variável</option>
                    </select>
                </label>
                <label>
                    {kind === 'INDEXED' ? 'Percentual do indexador (%)' : 'Taxa esperada (%)'}
                    <input name="rate" type="number" step="any" defaultValue={a?.expectedRate ?? ''} />
                </label>
                {kind === 'INDEXED' ? (
                    <>
                        <label>
                            Indexador
                            <input name="indexer" defaultValue={a?.indexer ?? ''} />
                        </label>
                        <label>
                            Hipótese anual do indexador (%)
                            <input
                                name="indexRate"
                                type="number"
                                step="any"
                                defaultValue={a?.indexerAnnualRate ?? ''}
                            />
                        </label>
                    </>
                ) : (
                    <label>
                        Periodicidade
                        <select name="period" defaultValue={a?.periodicity ?? 'ANNUAL'}>
                            <option value="ANNUAL">Anual</option>
                            <option value="MONTHLY">Mensal</option>
                        </select>
                    </label>
                )}
                <label>
                    Vencimento
                    <DatePicker name="maturity" type="date" defaultValue={a?.maturityDate ?? ''} />
                </label>
                <label>
                    Reinvestimento anual (%)
                    <input name="reinvest" type="number" step="any" defaultValue={a?.reinvestmentAnnualRate ?? ''} />
                </label>
                <label>
                    Custos e tributos
                    <select value={cost} onChange={(e) => setCost(e.target.value as typeof cost)}>
                        <option value="GROSS">Projeção bruta</option>
                        <option value="EXPLICIT">Estimativa explícita</option>
                    </select>
                </label>
                {cost === 'EXPLICIT' && (
                    <>
                        <label>
                            Custo anual (%)
                            <input name="cost" type="number" step="any" defaultValue={a?.annualCostRate ?? ''} />
                        </label>
                        <label>
                            Tributo sobre ganhos (%)
                            <input name="tax" type="number" step="any" defaultValue={a?.gainTaxRate ?? ''} />
                        </label>
                    </>
                )}
            </div>
            <h3>Movimentações futuras</h3>
            {flows.map((f, i) => (
                <div key={i} className={styles.controls}>
                    <label>
                        Data
                        <DatePicker
                            type="date"
                            value={f.date}
                            onChange={(e) =>
                                setFlows((old) => old.map((v, j) => (j === i ? { ...v, date: e.target.value } : v)))
                            }
                        />
                    </label>
                    <label>
                        Tipo
                        <select
                            value={f.type}
                            onChange={(e) =>
                                setFlows((old) => old.map((v, j) => (j === i ? { ...v, type: e.target.value } : v)))
                            }
                        >
                            <option value="DEPOSIT">Aporte</option>
                            <option value="WITHDRAWAL">Resgate</option>
                        </select>
                    </label>
                    <label>
                        Valor (centavos)
                        <input
                            value={f.amountInCents}
                            onChange={(e) =>
                                setFlows((old) =>
                                    old.map((v, j) => (j === i ? { ...v, amountInCents: e.target.value } : v)),
                                )
                            }
                        />
                    </label>
                    <button type="button" onClick={() => setFlows((old) => old.filter((_, j) => j !== i))}>
                        Remover
                    </button>
                </div>
            ))}
            <button
                type="button"
                onClick={() => setFlows((old) => [...old, { date: '', type: 'DEPOSIT', amountInCents: '' }])}
            >
                Adicionar movimentação
            </button>
            <p role="status">{message}</p>
            <button type="submit" disabled={pending}>
                {pending ? 'Salvando…' : 'Salvar premissas'}
            </button>
        </form>
    );
}
