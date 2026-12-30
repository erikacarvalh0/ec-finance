'use client';

import { type ReactNode } from 'react';
import Link from 'next/link';
import { Table } from '@erikacarvalho/design-system/Table';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { formatMonth } from '@/lib/format';

import styles from './index.module.css';
import { TableFooter, usePaging } from '@/components/table-footer';
import { TableTotal } from '@/components/table-footer/table-total';
import { EmptyState } from '@/components/empty-state';
import { CategoryBadge } from '@/components/category-badge';
import { StatusBadge, type StatusBadgeTone } from '@/components/status-badge';
import {
    BulkActionsBar,
    RowCheckbox,
    RowSelectionProvider,
    SelectAllCheckbox,
    useRowSelection,
} from '@/components/bulk-actions';

// The class only carries the narrow-table padding; the look is StatusBadge's.
const badge = (value: string, tone?: StatusBadgeTone) => (
    <StatusBadge tone={tone} className={styles['expense-table__badge']}>
        {value}
    </StatusBadge>
);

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
    /** What it adds to the table's total, in cents (nothing once canceled). */
    countedInCents: string;
    /** Imported from a card invoice (not registered by hand). */
    imported?: boolean;
    /** When it was bought; `date` is when it is paid (a card purchase: its invoice's due date). */
    purchaseDate: string;
    /** For the bulk actions: the expense, the month of this row, its status and whether it is paid on its own. */
    sourceId?: string;
    month?: string;
    state?: string;
    settleable?: boolean;
    /** The card invoice that pays it, if any. */
    invoice?: { cardId: string; period: string } | null;
    actions: ReactNode;
};

/**
 * The month's expenses. With `categories` (the active list), rows can be checked
 * to change their category or mark them paid at once. On phones and tablets
 * each row is a card (only CSS: see index.module.css).
 */
export function ExpenseTable({
    rows: serverRows,
    categories,
    cards = [],
}: {
    rows: ExpenseTableRow[];
    categories?: Array<{ id: string; name: string }>;
    /** To name the invoices of the checked card purchases. */
    cards?: Array<{ id: string; name: string }>;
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
    // The invoices that pay the checked card purchases still pending.
    const invoices = [
        ...new Map(
            checked.flatMap(({ invoice, state }) =>
                invoice && state === 'PENDING' ? [[invoice.cardId + ':' + invoice.period, invoice] as const] : [],
            ),
        ).values(),
    ];
    const paging = usePaging(rows, 25);
    const canceled = rows.filter((row) => row.state === 'CANCELED').length;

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
                        unavailable: invoices.length ? undefined : 'Nenhuma das linhas selecionadas está pendente.',
                        note: invoices.length > 0 && (
                            <>
                                Compras no cartão são pagas pela fatura. Registre o pagamento em{' '}
                                {invoices.map(({ cardId, period }, index) => (
                                    <span key={cardId + period}>
                                        {index > 0 && ', '}
                                        <Link href={`/cards/${encodeURIComponent(cardId)}/invoices/${period}`}>
                                            {cards.find((card) => card.id === cardId)?.name ?? 'Cartão'} ·{' '}
                                            {formatMonth(period)}
                                        </Link>
                                    </span>
                                ))}
                                .
                            </>
                        ),
                    }}
                />
            )}
            <div
                className={[styles['expense-table'], categories && styles['expense-table--selectable']]
                    .filter(Boolean)
                    .join(' ')}
                // The ECDS Table takes no name of its own.
                role="group"
                aria-label="Despesas"
            >
                <Table
                    paginationConfig={{ itemsPerPage: paging.footer.size, maxPagesNums: 0 }}
                    data={paging.visible.map((row) => ({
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
                <TableTotal
                    totalInCents={rows.reduce((sum, row) => sum + BigInt(row.countedInCents), BigInt(0))}
                    count={rows.length - canceled}
                    noun={['despesa', 'despesas']}
                    paged={rows.length > paging.footer.size}
                    left={canceled}
                    leftNoun={['cancelada não entra', 'canceladas não entram']}
                />
                <TableFooter label="Paginação de despesas" noun="despesas" {...paging.footer} />
            </div>
        </RowSelectionProvider>
    );
}
