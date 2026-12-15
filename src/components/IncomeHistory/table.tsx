'use client';

import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import type { IncomeHistoryRow } from './index';
import { DataTable } from '@/components/data-table';
import styles from './index.module.css';
import { EmptyState } from '@/components/empty-state';
import { CategoryBadge } from '@/components/category-badge';

/** History table, including incomes just added on this page (see live-list). */
export function IncomeHistoryTable({ rows: serverRows }: { rows: IncomeHistoryRow[] }) {
    const rows = useLiveItems(LIVE_LISTS.incomes, serverRows);
    if (!rows.length) return <EmptyState message="Nenhuma entrada registrada." />;
    return (
        <DataTable label="Histórico de entradas">
            <thead>
                <tr>
                    <th scope="col">Data</th>
                    <th scope="col">Descrição</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Categoria</th>
                    <th scope="col" data-align="end">
                        Valor
                    </th>
                    <th scope="col">Ações</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.id}>
                        <td className={styles.nowrap}>{row.date}</td>
                        <td>{row.description}</td>
                        <td>{row.type}</td>
                        <td>
                            <CategoryBadge name={row.category} color={row.categoryColor} />
                        </td>
                        <td data-align="end" className={styles.amount}>
                            {row.amount}
                        </td>
                        <td>{row.actions}</td>
                    </tr>
                ))}
            </tbody>
        </DataTable>
    );
}
