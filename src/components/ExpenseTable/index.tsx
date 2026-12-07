'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ecds-v1/compat';
import { Table } from '@erikacarvalho/react/Table';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

import styles from './index.module.css';

const badgeVariants: Record<string, string> = {
    Alimentação: 'food',
    Moradia: 'home',
    Transporte: 'transport',
    Pago: 'paid',
    Paga: 'paid',
    Pendente: 'pending',
};

function badge(value: string) {
    const variant = badgeVariants[value];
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
        return <p>Nenhuma despesa registrada.</p>;
    }

    return (
        <div className={styles['expense-table']}>
            <Table
                paginationConfig={{ itemsPerPage: pageSize, maxPagesNums: 0 }}
                data={visibleRows.map((row) => ({
                    date: row.date,
                    description: row.description,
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
            {pageCount > 1 && (
                <nav aria-label="Paginação de despesas" className={styles['expense-table__pagination']}>
                    <Button type="button" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        Anterior
                    </Button>
                    <span>
                        Página {page} de {pageCount}
                    </span>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={page === pageCount}
                        onClick={() => setPage(page + 1)}
                    >
                        Próxima
                    </Button>
                </nav>
            )}
        </div>
    );
}
