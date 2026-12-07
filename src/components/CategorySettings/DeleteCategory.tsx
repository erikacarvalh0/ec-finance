'use client';
import { useEffect, useState } from 'react';
import { Button } from '@erikacarvalho/react/Button';
import { Select } from '@/components/ecds-v1/compat';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';
import type { CategoryUsage, ManagedCategory } from '@/modules/categories/management';
import styles from './index.module.css';

const KIND_LABELS = { expense: 'Despesa', income: 'Entrada', transaction: 'Cartão' } as const;

function plural(count: number, one: string, many: string) {
    return `${count} ${count === 1 ? one : many}`;
}

/** Summary of what uses the category, e.g. "2 despesas, 1 lançamento do cartão e 3 orçamentos". */
export function describeUsage({ expenses, incomes, transactions, budgets }: CategoryUsage['counts']) {
    const parts = [
        expenses && plural(expenses, 'despesa', 'despesas'),
        incomes && plural(incomes, 'entrada', 'entradas'),
        transactions && plural(transactions, 'lançamento do cartão', 'lançamentos do cartão'),
        budgets && plural(budgets, 'orçamento', 'orçamentos'),
    ].filter(Boolean) as string[];
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : (parts[0] ?? '');
}

export function DeleteCategory({
    row,
    others,
    busy,
    onDelete,
}: {
    row: ManagedCategory;
    /** Other categories of the same type, the possible destinations. */
    others: ManagedCategory[];
    busy: boolean;
    onDelete: (moveTo?: string) => void;
}) {
    const [usage, setUsage] = useState<CategoryUsage | null>(null);
    const [failed, setFailed] = useState(false);
    const [moveTo, setMoveTo] = useState('');

    useEffect(() => {
        let active = true;
        fetch('/api/settings/categories?usage=' + encodeURIComponent(row.id))
            .then(async (response) => {
                const result = await response.json();
                if (!response.ok || !result.usage) throw new Error();
                if (active) setUsage(result.usage);
            })
            .catch(() => active && setFailed(true));
        return () => {
            active = false;
        };
    }, [row.id]);

    if (failed) return <p role="status">Não foi possível verificar o uso da categoria. Feche e tente novamente.</p>;
    if (!usage) return <p role="status">Verificando o uso de {row.name}…</p>;

    const { counts, records } = usage;
    const total = counts.expenses + counts.incomes + counts.transactions + counts.budgets;
    if (total === 0)
        return (
            <div className={styles['category-settings__delete']}>
                <p>Excluir {row.name}? Ela não é usada por nenhum registro.</p>
                <div className={styles['category-settings__delete-actions']}>
                    <Button rounded type="button" theme="cancel" isDisabled={busy} action={() => onDelete()}>
                        Excluir
                    </Button>
                </div>
            </div>
        );

    const listed = counts.expenses + counts.incomes + counts.transactions;
    const target = others.find((c) => c.id === moveTo);
    return (
        <div className={styles['category-settings__delete']}>
            <p>
                {row.name} está em uso: {describeUsage(counts)}. Para excluir, mova esses registros para outra
                categoria.
            </p>
            {records.length > 0 && (
                <div className={styles['category-settings__usage']}>
                    <table>
                        <caption>Registros que usam {row.name}</caption>
                        <thead>
                            <tr>
                                <th scope="col">Data</th>
                                <th scope="col">Descrição</th>
                                <th scope="col">Tipo</th>
                                <th scope="col">Valor</th>
                            </tr>
                        </thead>
                        <tbody>
                            {records.map((r) => (
                                <tr key={r.kind + r.id}>
                                    <td>{r.date ? formatDate(new Date(r.date + 'T00:00:00Z')) : '—'}</td>
                                    <td>{r.description}</td>
                                    <td>{KIND_LABELS[r.kind]}</td>
                                    <td>{formatCurrency(BigInt(r.amountInCents))}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {listed > records.length && (
                        <p>
                            Mostrando os {records.length} mais recentes de {listed}.
                        </p>
                    )}
                </div>
            )}
            {others.length === 0 ? (
                <p>Crie outra categoria do mesmo tipo para receber esses registros.</p>
            ) : (
                <>
                    <Select
                        name="move-to"
                        label="Mover registros para"
                        placeholder="Escolha uma categoria"
                        value={moveTo}
                        onValueChange={setMoveTo}
                        disabled={busy}
                        options={others.map((c) => ({ value: c.id, label: c.name }))}
                    />
                    {counts.budgets > 0 && (
                        <p className={styles['category-settings__hint']}>
                            Orçamentos passam para a categoria escolhida. Nos meses em que ela já tem orçamento, o dela
                            é mantido.
                        </p>
                    )}
                    <div className={styles['category-settings__delete-actions']}>
                        <Button
                            rounded
                            type="button"
                            theme="cancel"
                            isDisabled={busy || !target}
                            action={() => target && onDelete(target.id)}
                        >
                            Mover e excluir
                        </Button>
                    </div>
                </>
            )}
        </div>
    );
}
