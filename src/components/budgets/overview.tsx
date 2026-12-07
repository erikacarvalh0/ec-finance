'use client';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { useState, useEffect, useRef } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { BudgetLimitForm, NewCategoryForm } from './forms';
import { CopyPreviousMonthBudgets } from './copy-previous';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import styles from './overview.module.css';
import { FilterBar } from '@/components/form-field';
import { MonthField } from '@/components/form-field/month-field';
type Row = { id: string; order?: string; name: string; spent: string; limit: string | null; simulated: string | null };
const money = (n: bigint | string) => formatCurrency(Number(n));
const pct = (s: bigint, l: bigint) => Number((s * BigInt(10000)) / l) / 100;
const percent = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
export function BudgetOverview({ period, rows: serverRows }: { period: string; rows: Row[] }) {
    // Includes categories just created in the dialog, before the page re-renders (see live-list).
    const rows = useLiveItems(LIVE_LISTS.budgetCategories, serverRows);
    const [search, setSearch] = useState(''),
        [page, setPage] = useState(1),
        [size, setSize] = useState(10),
        [dialog, setDialog] = useState<Row | 'category' | 'all' | null>(null);
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        if (dialog) ref.current?.showModal();
    }, [dialog]);
    const total = rows.reduce((n, r) => n + BigInt(r.spent), BigInt(0)),
        defined = rows.filter((r) => r.limit !== null),
        limit = defined.reduce((n, r) => n + BigInt(r.limit!), BigInt(0)),
        covered = defined.reduce((n, r) => n + BigInt(r.spent), BigInt(0));
    const filtered = rows.filter((r) => r.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),
        pages = Math.max(1, Math.ceil(filtered.length / size)),
        current = Math.min(page, pages);
    return (
        <div className={`finance-page ${styles.page}`}>
            <header className={styles.header}>
                <div>
                    <h1>Orçamentos</h1>
                    <p>Acompanhe os gastos e configure os limites mensais por categoria.</p>
                </div>
                <Button onClick={() => setDialog('all')}>Definir orçamento</Button>
            </header>
            <FilterBar action="/budgets" actions={<Button type="submit">Consultar</Button>}>
                <MonthField label="Mês de referência" name="period" defaultValue={period} required />
            </FilterBar>
            <IndicatorGrid label="Indicadores de orçamento">
                <IndicatorCard
                    title="Gasto nas categorias"
                    value={money(total)}
                    icon="expense"
                    detail="Todas as categorias do mês"
                />
                <IndicatorCard
                    title="Limites definidos"
                    value={defined.length + ' de ' + rows.length}
                    icon="limit"
                    detail="Categorias com orçamento salvo"
                />
                <IndicatorCard
                    title="Execução do orçamento"
                    value={limit > BigInt(0) ? percent(pct(covered, limit)) : 'Não calculada'}
                    icon="percentage"
                    detail={defined.length + ' de ' + rows.length + ' categorias consideradas'}
                />
            </IndicatorGrid>
            <section className={styles.card}>
                <header className={styles.header}>
                    <h2>Orçamento por categoria</h2>
                    <Button variant="secondary" onClick={() => setDialog('category')}>
                        + Nova categoria
                    </Button>
                </header>
                <div className={styles.header}>
                    <label>
                        Buscar categoria
                        <Input
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                        />
                    </label>
                    <Select
                        name="size"
                        label="Itens por página"
                        value={String(size)}
                        onValueChange={(value) => {
                            setSize(Number(value));
                            setPage(1);
                        }}
                        options={PAGE_SIZE_OPTIONS}
                    />
                </div>
                <div className={styles.scroll}>
                    <table>
                        <thead>
                            <tr>
                                {['Categoria', 'Gasto', 'Limite', 'Execução', 'Situação', 'Ação'].map((h) => (
                                    <th key={h}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.slice((current - 1) * size, current * size).map((r) => {
                                const s = BigInt(r.spent),
                                    l = r.limit === null ? null : BigInt(r.limit),
                                    p = l === null ? null : pct(s, l),
                                    status =
                                        l === null
                                            ? 'Sem orçamento'
                                            : s > l
                                              ? 'Limite excedido'
                                              : s === l
                                                ? 'Limite atingido'
                                                : s * BigInt(100) >= l * BigInt(80)
                                                  ? 'Atenção'
                                                  : 'Dentro do limite';
                                return (
                                    <tr key={r.id}>
                                        <td>{r.name}</td>
                                        <td className={styles.amount}>{money(s)}</td>
                                        <td className={styles.amount}>{l === null ? 'Não definido' : money(l)}</td>
                                        <td>
                                            {p === null ? (
                                                '—'
                                            ) : (
                                                <>
                                                    <progress
                                                        max={100}
                                                        value={Math.max(0, Math.min(100, p))}
                                                        aria-label={'Execução de ' + r.name}
                                                    />
                                                    <span>{percent(p)}</span>
                                                </>
                                            )}
                                        </td>
                                        <td>{status}</td>
                                        <td>
                                            <Button variant="ghost" onClick={() => setDialog(r)}>
                                                {l === null ? 'Definir limite' : 'Editar limite'}
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {!filtered.length && <p>Nenhuma categoria encontrada.</p>}
                {pages > 1 && (
                    <nav className={styles.header} aria-label="Paginação das categorias">
                        <Button disabled={current === 1} onClick={() => setPage(current - 1)}>
                            Anterior
                        </Button>
                        <span>
                            {current} de {pages}
                        </span>
                        <Button disabled={current === pages} onClick={() => setPage(current + 1)}>
                            Próxima
                        </Button>
                    </nav>
                )}
            </section>
            <section className={styles.grid}>
                <article className={styles.card}>
                    <h2>Distribuição do gasto</h2>
                    {total > BigInt(0) ? (
                        rows
                            .filter((r) => BigInt(r.spent) > BigInt(0))
                            .sort((a, b) => (BigInt(a.spent) > BigInt(b.spent) ? -1 : 1))
                            .map((r) => (
                                <div key={r.id}>
                                    <p>
                                        {r.name} · {money(r.spent)} · {percent(pct(BigInt(r.spent), total))}
                                    </p>
                                    <progress
                                        max={100}
                                        value={Math.min(100, pct(BigInt(r.spent), total))}
                                        aria-label={r.name}
                                    />
                                </div>
                            ))
                    ) : (
                        <p>Nenhum gasto registrado nas categorias.</p>
                    )}
                </article>
                <article className={styles.card}>
                    <h2>Reutilizar orçamento</h2>
                    <p>Copie somente os limites ainda não definidos. Gastos e lançamentos não são copiados.</p>
                    <CopyPreviousMonthBudgets targetPeriod={period} categoryCount={rows.length} />
                </article>
                <article className={styles.card}>
                    <h2>Saldo acumulado</h2>
                    <p>
                        Simulação: limite do mês mais a sobra positiva do mês anterior. Não altera limites ou alertas.
                    </p>
                    {rows.map((r) => (
                        <p key={r.id}>
                            {r.name}: {r.simulated === null ? '—' : money(r.simulated)}
                        </p>
                    ))}
                </article>
            </section>
            {dialog && (
                <dialog
                    ref={ref}
                    className={styles.dialog}
                    onCancel={() => setDialog(null)}
                    aria-labelledby="budget-dialog-title"
                >
                    <header className={styles.header}>
                        <h2 id="budget-dialog-title">
                            {dialog === 'category'
                                ? 'Nova categoria'
                                : dialog === 'all'
                                  ? 'Definir orçamento'
                                  : 'Definir limite · ' + dialog.name}
                        </h2>
                        <Button variant="ghost" onClick={() => setDialog(null)} aria-label="Fechar">
                            ×
                        </Button>
                    </header>
                    {dialog === 'category' ? (
                        <NewCategoryForm />
                    ) : dialog === 'all' ? (
                        <BulkBudget rows={rows} period={period} />
                    ) : (
                        <>
                            <p>Mês: {period}</p>
                            <BudgetLimitForm
                                categoryId={dialog.id}
                                period={period}
                                currentLimitInCents={dialog.limit}
                            />
                        </>
                    )}
                </dialog>
            )}
        </div>
    );
}
import { useRouter } from 'next/navigation';
import { refreshServerData } from '@/components/server-render/watchdog';
import { FormFeedback, useFormConfirmation } from '@/components/FormFeedback';
import { PAGE_SIZE_OPTIONS } from '@/components/finance/select-options';
import { formatCurrency } from '@/lib/money';
function BulkBudget({ rows, period }: { rows: readonly Row[]; period: string }) {
    const router = useRouter(),
        confirmation = useFormConfirmation(),
        [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    return (
        <form
            noValidate
            onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const data = new FormData(e.currentTarget);
                setError('');
                confirmation.clear();
                try {
                    const limits = rows.flatMap((r) => {
                        const raw = String(data.get(r.id) ?? '').trim();
                        if (!raw) return [];
                        const m = /^(\d{1,16})(?:[.,](\d{1,2}))?$/.exec(raw);
                        if (!m) throw Error('Limite inválido: ' + r.name);
                        const cents = BigInt(m[1]) * BigInt(100) + BigInt((m[2] ?? '').padEnd(2, '0'));
                        if (cents <= BigInt(0)) throw Error('Limite deve ser positivo: ' + r.name);
                        return [{ categoryId: r.id, limitInCents: cents.toString() }];
                    });
                    if (!limits.length) throw Error('Informe pelo menos um limite.');
                    setBusy(true);
                    const res = await fetch('/api/budgets', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ period, limits }),
                    });
                    if (!res.ok) throw Error('Não foi possível salvar os limites.');
                    confirmation.confirm('Orçamento atualizado.');
                    refreshServerData(router);
                } catch (err) {
                    setError(err instanceof Error ? err.message : 'Erro ao salvar.');
                } finally {
                    setBusy(false);
                }
            }}
        >
            <p>Mês: {period}. Campos vazios preservam limites existentes.</p>
            {rows.map((r) => (
                <label key={r.id}>
                    {r.name}
                    <Input
                        name={r.id}
                        inputMode="decimal"
                        defaultValue={r.limit === null ? '' : (Number(r.limit) / 100).toFixed(2)}
                    />
                </label>
            ))}
            <p role="alert">{error}</p>
            <FormFeedback message={confirmation.message} />
            <Button type="submit" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar orçamento'}
            </Button>
        </form>
    );
}
