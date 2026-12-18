'use client';

import Link from 'next/link';
import { AppDialog } from '@/components/app-dialog';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import kit from '@/components/form-kit/fields.module.css';
import { StatusBadge } from '@/components/status-badge';
import { TableFooter, usePaging } from '@/components/table-footer';
import { formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { occurrenceStatusLabel, type OccurrenceKind, type OccurrenceStatus } from './occurrence-status';
import styles from './planning-view.module.css';

export type PlanningEntry = {
    /** Unique within the month. */
    key: string;
    description: string;
    /** What counts in the month's total: zero once cancelled. */
    amountInCents: string;
    status: OccurrenceStatus;
    imported?: boolean;
    /** A fixed card purchase expected again: its invoice was not imported yet. */
    expected?: boolean;
    /** A card purchase: it is paid through this invoice. */
    invoiceHref?: string;
};

type Month = {
    period: string;
    incomeInCents: string;
    expenseInCents: string;
    balanceInCents: string;
    incomes: PlanningEntry[];
    expenses: PlanningEntry[];
};

/**
 * The entries behind one month of Planejamento, read-only. Changes are made
 * where the entries live: Entradas, Despesas or the card's invoice.
 */
export function PlanningMonthDialog({ month, onClose }: { month: Month; onClose: () => void }) {
    const label = formatMonth(month.period);
    const balance = BigInt(month.balanceInCents);

    return (
        <AppDialog title={label.charAt(0).toUpperCase() + label.slice(1)} size="lg" onClose={onClose}>
            <dl className={styles.monthSummary}>
                <div>
                    <dt>Entradas</dt>
                    <dd>{formatCurrency(BigInt(month.incomeInCents))}</dd>
                </div>
                <div>
                    <dt>Despesas</dt>
                    <dd>{formatCurrency(BigInt(month.expenseInCents))}</dd>
                </div>
                <div>
                    <dt>Saldo</dt>
                    <dd className={balance < BigInt(0) ? styles.negative : undefined}>{formatCurrency(balance)}</dd>
                </div>
            </dl>
            <Entries title="Entradas" kind="income" entries={month.incomes} />
            <Entries title="Despesas" kind="expense" entries={month.expenses} />
            <div className={kit.actions}>
                <Link href={`/incomes?month=${month.period}`}>Abrir em Entradas</Link>
                <Link href={`/expenses?month=${month.period}`}>Abrir em Despesas</Link>
            </div>
        </AppDialog>
    );
}

function Entries({ title, kind, entries }: { title: string; kind: OccurrenceKind; entries: PlanningEntry[] }) {
    const paging = usePaging(entries);
    return (
        <section className={styles.entries}>
            <h3>{title}</h3>
            {entries.length === 0 ? (
                <EmptyState
                    compact
                    message={kind === 'income' ? 'Nenhuma entrada no mês.' : 'Nenhuma despesa no mês.'}
                />
            ) : (
                <>
                    <DataTable label={title} cards>
                        <thead>
                            <tr>
                                <th scope="col">Descrição</th>
                                <th scope="col">Situação</th>
                                <th scope="col" data-align="end">
                                    Valor
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {paging.visible.map((entry) => (
                                <tr key={entry.key}>
                                    <th scope="row" data-card="title">
                                        <span className={styles.description}>
                                            {entry.description}
                                            {entry.imported && <StatusBadge tone="imported">Importada</StatusBadge>}
                                        </span>
                                    </th>
                                    <td data-card="status">
                                        {entry.expected ? (
                                            <StatusBadge>Prevista</StatusBadge>
                                        ) : entry.invoiceHref ? (
                                            <Link href={entry.invoiceHref}>
                                                {entry.status === 'SETTLED' ? 'Paga na fatura' : 'Na fatura'}
                                            </Link>
                                        ) : (
                                            <StatusBadge>{occurrenceStatusLabel(kind, entry.status)}</StatusBadge>
                                        )}
                                    </td>
                                    <td data-card="amount" data-align="end">
                                        {formatCurrency(BigInt(entry.amountInCents))}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTable>
                    <TableFooter
                        label={`Paginação: ${title}`}
                        noun={kind === 'income' ? 'entradas' : 'despesas'}
                        {...paging.footer}
                    />
                </>
            )}
        </section>
    );
}
