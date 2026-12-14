'use client';

import { useState, type ReactNode } from 'react';
import { Table } from '@erikacarvalho/react/Table';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

import styles from './index.module.css';
import { Pagination } from '@/components/pagination';
import { EmptyState } from '@/components/empty-state';

const badgeVariants: Record<string, string> = {
    Alimentação: 'food',
    Moradia: 'home',
    Transporte: 'transport',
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
    paymentMethod: string;
    installments: string;
    amount: string;
    status: string;
    /** Imported from a card invoice (not registered by hand). */
    imported?: boolean;
    /** A card purchase's own date; `date` is then the due date of the invoice that pays it. */
    purchaseDate?: string;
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
                    date: row.purchaseDate ? (
                        <span className={styles['expense-table__date']}>
                            {row.date}
                            <small>Compra em {row.purchaseDate}</small>
                        </span>
                    ) : (
                        row.date
                    ),
                    description: row.imported ? (
                        <span className={styles['expense-table__description']}>
                            {row.description} {badge('Importada', 'imported')}
                        </span>
                    ) : (
                        row.description
                    ),
                    category: badge(row.category),
                    paymentMethod: row.paymentMethod,
                    installments: row.installments,
                    amount: row.amount,
                    status: badge(row.status),
                    actions: <div key={row.id}>{row.actions}</div>,
                }))}
            >
                <th scope="col">Data</th>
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
