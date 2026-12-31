'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Select } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { refreshServerData } from '@/components/server-render/watchdog';
import styles from './index.module.css';

/**
 * Which rows of a table are checked. Ids no longer in `rowIds` (another page,
 * a row that left the list) drop out of the selection.
 */
export function useRowSelection(rowIds: string[]) {
    const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
    const selected = rowIds.filter((id) => checked.has(id));
    const all = rowIds.length > 0 && selected.length === rowIds.length;
    return {
        selected,
        isSelected: (id: string) => checked.has(id),
        all,
        some: selected.length > 0 && !all,
        toggle: (id: string) =>
            setChecked((current) => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
            }),
        toggleAll: () => setChecked(all ? new Set() : new Set(rowIds)),
        clear: () => setChecked(new Set()),
    };
}

export type RowSelection = ReturnType<typeof useRowSelection>;

// The checkboxes read the selection from context, not props: the ECDS Table keeps
// its rows in state and swaps them in an effect, so a cell rendered from props
// would show the old value for a render (and flicker back) after each click.
const SelectionContext = createContext<RowSelection | null>(null);

export function RowSelectionProvider({ selection, children }: { selection: RowSelection; children: ReactNode }) {
    return <SelectionContext.Provider value={selection}>{children}</SelectionContext.Provider>;
}

function useSelection() {
    const selection = useContext(SelectionContext);
    if (!selection) throw new Error('Row checkboxes need a RowSelectionProvider');
    return selection;
}

/** The checkbox of the header cell: checks or clears every row listed. Where rows are cards, its text shows too. */
export function SelectAllCheckbox() {
    const selection = useSelection();
    return (
        <label className={styles.selectAll}>
            <input
                type="checkbox"
                className={styles.checkbox}
                aria-label="Selecionar todas as linhas"
                checked={selection.all}
                ref={(input) => {
                    if (input) input.indeterminate = selection.some;
                }}
                onChange={selection.toggleAll}
            />
            <span>Selecionar todas</span>
        </label>
    );
}

export function RowCheckbox({ id, label }: { id: string; label: string }) {
    const selection = useSelection();
    return (
        <input
            type="checkbox"
            className={styles.checkbox}
            aria-label={'Selecionar ' + label}
            checked={selection.isSelected(id)}
            onChange={() => selection.toggle(id)}
        />
    );
}

async function post(url: string, body: unknown) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error();
}

/**
 * The bar shown above a table while rows are checked: change their category, or
 * mark them paid/received. `status.items` are the checked rows that can take it.
 * An empty list hides the button, or, with `status.unavailable`, disables it and
 * says why. `status.note` shows for the checked rows the button leaves out.
 */
export function BulkActionsBar({
    selection,
    noun,
    categories,
    categoryUrl,
    categoryTarget,
    status,
}: {
    selection: RowSelection;
    /** Singular and plural, e.g. ['despesa', 'despesas']. */
    noun: [string, string];
    categories: Array<{ id: string; name: string }>;
    categoryUrl: string;
    /** The records behind the checked rows (one record can show in several rows), as `categoryUrl` takes them. */
    categoryTarget: { count: number; body: object };
    status: {
        label: string;
        kind: 'expense' | 'income';
        items: Array<{ sourceId: string; month: string }>;
        unavailable?: string;
        note?: ReactNode;
    };
}) {
    const router = useRouter();
    const [categoryId, setCategoryId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');
    const count = selection.selected.length;

    async function run(action: () => Promise<void>, message: string) {
        if (busy) return;
        setBusy(true);
        setError('');
        setDone('');
        try {
            await action();
            selection.clear();
            setCategoryId('');
            setDone(message);
            refreshServerData(router);
        } catch {
            setError('Não foi possível atualizar as linhas selecionadas. Tente de novo.');
        } finally {
            setBusy(false);
        }
    }

    const plural = (n: number) => `${n} ${n === 1 ? noun[0] : noun[1]}`;

    return (
        <>
            {count > 0 && (
                <div role="region" aria-label="Ações em lote" className={styles.bar} aria-busy={busy}>
                    <div className={styles.header}>
                        <p className={styles.count}>
                            {count === 1 ? '1 linha selecionada' : `${count} linhas selecionadas`}
                        </p>
                        <button type="button" className={styles.clear} disabled={busy} onClick={selection.clear}>
                            Limpar seleção
                        </button>
                    </div>
                    <div className={styles.actions}>
                        <div className={styles.category}>
                            <Select
                                name="bulk-category"
                                label="Categoria"
                                value={categoryId}
                                onValueChange={setCategoryId}
                                placeholder="Escolha a categoria"
                                options={[
                                    { value: 'none', label: 'Sem categoria' },
                                    ...categories.map((category) => ({ value: category.id, label: category.name })),
                                ]}
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                disabled={busy || !categoryId}
                                onClick={() =>
                                    run(
                                        () =>
                                            post(categoryUrl, {
                                                ...categoryTarget.body,
                                                categoryId: categoryId === 'none' ? null : categoryId,
                                            }),
                                        `Categoria alterada em ${plural(categoryTarget.count)}.`,
                                    )
                                }
                            >
                                Alterar categoria
                            </Button>
                        </div>
                        {(status.items.length > 0 || status.unavailable) && (
                            <Button
                                type="button"
                                disabled={busy || status.items.length === 0}
                                onClick={() =>
                                    run(
                                        () =>
                                            post('/api/forecast/bulk', {
                                                kind: status.kind,
                                                status: 'SETTLED',
                                                items: status.items,
                                            }),
                                        `${plural(status.items.length)} ${status.kind === 'expense' ? (status.items.length === 1 ? 'marcada como paga' : 'marcadas como pagas') : status.items.length === 1 ? 'marcada como recebida' : 'marcadas como recebidas'}.`,
                                    )
                                }
                            >
                                {status.label}
                            </Button>
                        )}
                    </div>
                    {status.items.length === 0 && status.unavailable ? (
                        <p className={styles.note}>{status.unavailable}</p>
                    ) : null}
                    {status.note ? <p className={styles.note}>{status.note}</p> : null}
                    <p className={styles.error} role="alert">
                        {error}
                    </p>
                </div>
            )}
            <FormFeedback message={done} />
        </>
    );
}
