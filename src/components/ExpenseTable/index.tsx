'use client';

import { useState, type ReactNode } from 'react';
import { Table } from '@erikacarvalho/react/Table';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

import styles from './index.module.css';
import { Pagination } from '@/components/pagination';
import { EmptyState } from '@/components/empty-state';
import { CategoryBadge } from '@/components/category-badge';
import {
    BulkActionsBar,
    RowCheckbox,
    RowSelectionProvider,
    SelectAllCheckbox,
    useRowSelection,
} from '@/components/bulk-actions';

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
    /** For the bulk actions: the expense, the month of this row, its status and whether it is paid on its own. */
    sourceId?: string;
    month?: string;
    state?: string;
    settleable?: boolean;
    actions: ReactNode;
};

/**
 * The month's expenses. With `categories` (the active list), rows can be checked
 * to change their category or mark them paid at once.
 */
export function ExpenseTable({
    rows: serverRows,
    categories,
}: {
    rows: ExpenseTableRow[];
    categories?: Array<{ id: string; name: string }>;
}) {
    // Includes expenses just added on this page (see live-list).
    const rows = useLiveItems(LIVE_LISTS.expenses, serverRows);
    const selection = useRowSelection(rows.map((row) => row.id));
    const checked = rows.filter((row) => selection.isSelected(row.id));
    const payable = [
        ...new Map(
            checked
                .filter((row) => row.settleable && row.state === 'PENDING' && row.sourceId && row.month)
                .map((row) => [row.sourceId + ':' + row.month, { sourceId: row.sourceId!, month: row.month! }]),
        ).values(),
    ];
    const pageSize = 20;
    const [requestedPage, setPage] = useState(1);
    const pageCount = Math.ceil(rows.length / pageSize);
    const page = Math.min(requestedPage, Math.max(1, pageCount));
    const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

    if (!rows.length) {
        return <EmptyState message="Nenhuma despesa registrada." />;
    }

    return (
        <RowSelectionProvider selection={selection}>
            {categories && (
                <BulkActionsBar
                    selection={selection}
                    noun={['despesa', 'despesas']}
                    categories={categories}
                    categoryUrl="/api/expenses/bulk-category"
                    categoryIds={[...new Set(checked.flatMap((row) => (row.sourceId ? [row.sourceId] : [])))]}
                    status={{
                        label: 'Marcar como pagas',
                        kind: 'expense',
                        items: payable,
                        unavailable:
                            'Nenhuma pendente para pagar aqui: compras no cartão são pagas pela fatura, e as já pagas ficam como estão.',
                    }}
                />
            )}
            <div
                className={[styles['expense-table'], categories && styles['expense-table--selectable']]
                    .filter(Boolean)
                    .join(' ')}
            >
                <Table
                    paginationConfig={{ itemsPerPage: pageSize, maxPagesNums: 0 }}
                    data={visibleRows.map((row) => ({
                        ...(categories ? { select: <RowCheckbox id={row.id} label={row.description} /> } : {}),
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
                    {categories ? (
                        <th scope="col">
                            <SelectAllCheckbox />
                        </th>
                    ) : null}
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
        </RowSelectionProvider>
    );
}
