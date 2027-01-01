'use client';

import { useSearchParams } from 'next/navigation';
import { useLiveItems, useUpdateLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import type { IncomeHistoryRow } from './index';
import { DataTable } from '@/components/data-table';
import styles from './index.module.css';
import { EmptyState } from '@/components/empty-state';
import { CategoryBadge } from '@/components/category-badge';
import { CategoryPicker, type CategoryOption } from '@/components/CategoryPicker';
import { useCategoryChange } from '@/components/CategoryPicker/use-category-change';
import { StatusBadge } from '@/components/status-badge';
import { occurrenceStatusLabel } from '@/components/finance/occurrence-status';
import { INCOME_TYPES } from '@/modules/income/types';
import {
    BulkActionsBar,
    RowCheckbox,
    RowSelectionProvider,
    SelectAllCheckbox,
    useRowSelection,
} from '@/components/bulk-actions';

/**
 * History table, including incomes just added on this page (see live-list).
 * With `categories` (the active list), rows can be checked to change their
 * category or mark them received at once.
 */
export function IncomeHistoryTable({
    rows: serverRows,
    categories,
}: {
    rows: IncomeHistoryRow[];
    categories?: CategoryOption[];
}) {
    const rows = useLiveItems(LIVE_LISTS.incomes, serverRows);
    const updateRows = useUpdateLiveItems<IncomeHistoryRow>(LIVE_LISTS.incomes);
    const { change, error } = useCategoryChange('/api/incomes/bulk-category');
    const filteredBy = useSearchParams().get('categoryId');
    const selection = useRowSelection(rows.map((row) => row.id));
    if (!rows.length) return <EmptyState message="Nenhuma entrada registrada." />;
    const checked = rows.filter((row) => selection.isSelected(row.id));
    // Each income once: its category is the same in every month.
    const reclassified = [...new Set(checked.map((row) => row.sourceId))];

    function pickCategory(row: IncomeHistoryRow, category: CategoryOption | null) {
        const same = rows.filter((item) => item.sourceId === row.sourceId);
        const changed = same.map((item) => ({
            ...item,
            category: category?.name ?? 'Sem categoria',
            categoryColor: category?.color ?? null,
        }));
        const leaves = filteredBy && filteredBy !== category?.id;
        return change(
            { ids: [row.sourceId], categoryId: category?.id ?? null },
            {
                show: () => updateRows(leaves ? { remove: [row.sourceId] } : { upsert: changed }),
                undo: () => updateRows({ upsert: same }),
            },
        );
    }

    return (
        <RowSelectionProvider selection={selection}>
            {categories && (
                <BulkActionsBar
                    selection={selection}
                    noun={['entrada', 'entradas']}
                    categories={categories}
                    categoryUrl="/api/incomes/bulk-category"
                    categoryTarget={{ count: reclassified.length, body: { ids: reclassified } }}
                    status={{
                        label: 'Marcar como recebidas',
                        kind: 'income',
                        items: checked
                            .filter((row) => row.status !== 'SETTLED')
                            .map((row) => ({ sourceId: row.sourceId, month: row.month })),
                    }}
                />
            )}
            {error}
            <DataTable label="Histórico de entradas" cards>
                <thead>
                    <tr>
                        {categories ? (
                            <th scope="col" className={styles.select}>
                                <SelectAllCheckbox />
                            </th>
                        ) : null}
                        <th scope="col">Data</th>
                        <th scope="col">Descrição</th>
                        <th scope="col">Tipo</th>
                        <th scope="col">Categoria</th>
                        <th scope="col" data-align="end">
                            Valor
                        </th>
                        <th scope="col">Status</th>
                        <th scope="col">Ações</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.id}>
                            {categories ? (
                                <td data-card="select" className={styles.select}>
                                    <RowCheckbox id={row.id} label={row.description} />
                                </td>
                            ) : null}
                            <td data-card="start" data-label="Data" className={styles.nowrap}>
                                {row.date}
                            </td>
                            <td data-card="title">{row.description}</td>
                            <td data-card="end" data-label="Tipo">
                                <CategoryBadge
                                    name={row.type}
                                    color={INCOME_TYPES.find((item) => item.name === row.type)?.color}
                                />
                            </td>
                            <td data-card="tags">
                                {categories ? (
                                    <CategoryPicker
                                        of={row.description}
                                        name={row.category}
                                        color={row.categoryColor}
                                        categories={categories}
                                        onPick={(category) => pickCategory(row, category)}
                                    />
                                ) : (
                                    <CategoryBadge name={row.category} color={row.categoryColor} />
                                )}
                            </td>
                            <td data-card="amount" data-align="end" className={styles.amount}>
                                {row.amount}
                            </td>
                            <td data-card="status">
                                <StatusBadge>{occurrenceStatusLabel('income', row.status)}</StatusBadge>
                            </td>
                            <td data-card="actions">{row.actions}</td>
                        </tr>
                    ))}
                </tbody>
            </DataTable>
        </RowSelectionProvider>
    );
}
