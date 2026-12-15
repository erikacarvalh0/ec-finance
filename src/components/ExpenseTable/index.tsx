'use client';

import { useState, type ReactNode } from 'react';
import { Table } from '@erikacarvalho/react/Table';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

import styles from './index.module.css';
import { Pagination } from '@/components/pagination';
import { EmptyState } from '@/components/empty-state';
import { CategoryBadge } from '@/components/category-badge';

const badgeVariants: Record<string, string> = {
    Pago: 'paid',
    Paga: 'paid',
    Pendente: 'pending',
};

function badge(value: string, variant = badgeVariants[value]) {
    return (
        <span
            className={[styles['expense-table__badge'], variant && styles['expense-table__badge--' + variant]]
                .filter(Boolean)
                .join(' ')}
        >
            {value}
        </span>
    );
}

export type ExpenseTableRow = {
    id: string;
    date: string;
    description: string;
    category: string;
    /** The category's own color (see CategoryBadge); null without a category. */
    categoryColor?: string | null;
    paymentMethod: string;
    installments: string;
    amount: string;
    status: string;
    /** Imported from a card invoice (not registered by hand). */
    imported?: boolean;
    /** When it was bought; `date` is when it is paid (a card purchase: its invoice's due date). */
    purchaseDate: string;
    actions: ReactNode;
};

export function ExpenseTable({ rows: serverRows }: { rows: ExpenseTableRow[] }) {
    // Includes expenses just added on this page (see live-list).
    const rows = useLiveItems(LIVE_LISTS.expenses, serverRows);
    const pageSize = 20;
    const [requestedPage, setPage] = useState(1);
    const pageCount = Math.ceil(rows.length / pageSize);
    const page = Math.min(requestedPage, Math.max(1, pageCount));
    const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

    if (!rows.length) {
        return <EmptyState message="Nenhuma despesa registrada." />;
    }

    return (
        <div className={styles['expense-table']}>
            <Table
                paginationConfig={{ itemsPerPage: pageSize, maxPagesNums: 0 }}
                data={visibleRows.map((row) => ({
                    date: row.date,
                    purchaseDate: row.purchaseDate,
                    description: row.imported ? (
                        <span className={styles['expense-table__description']}>
                            {row.description} {badge('Importada', 'imported')}
                        </span>
                    ) : (
                        row.description
                    ),
                    category: <CategoryBadge name={row.category} color={row.categoryColor} />,
                    paymentMethod: row.paymentMethod,
                    installments: row.installments,
                    amount: row.amount,
                    status: badge(row.status),
                    actions: <div key={row.id}>{row.actions}</div>,
                }))}
            >
                <th scope="col">Vencimento</th>
                <th scope="col">Data da compra</th>
                <th scope="col">Descrição</th>
                <th scope="col">Categoria</th>
                <th scope="col">Forma de pagamento</th>
                <th scope="col">Parcelas</th>
                <th scope="col">Valor</th>
                <th scope="col">Status</th>
                <th scope="col">Ações</th>
            </Table>
            <Pagination label="Paginação de despesas" page={page} pages={pageCount} onPageChange={setPage} />
        </div>
    );
}
