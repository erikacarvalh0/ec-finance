'use client';

import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import type { IncomeHistoryRow } from './index';
import styles from './index.module.css';

/** History table, including incomes just added on this page (see live-list). */
export function IncomeHistoryTable({ rows: serverRows }: { rows: IncomeHistoryRow[] }) {
    const rows = useLiveItems(LIVE_LISTS.incomes, serverRows);
    if (!rows.length) return <p>Nenhuma entrada registrada.</p>;
    return (
        <div className={styles['income-history__scroll']}>
            <table>
                <thead>
                    <tr>
                        {['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor', 'Ações'].map((label) => (
                            <th key={label} scope="col">
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.id}>
                            <td>{row.date}</td>
                            <td>{row.description}</td>
                            <td>{row.type}</td>
                            <td>
                                <small>{row.category}</small>
                            </td>
                            <td>{row.amount}</td>
                            <td>{row.actions}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
