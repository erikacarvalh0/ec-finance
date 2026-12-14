import Link from 'next/link';
import type { ExpenseTableRow } from '@/components/ExpenseTable';
import { ExpenseRowActions } from '@/components/ExpenseRowActions';
import { LinkImportedTransactionForm } from '@/components/cards/card-forms';
import { listUserCards } from '@/modules/cards/service';
import { listCategories } from '@/modules/categories/service';
import { mapExpenseTableRow, type ExpenseTableRecord } from '@/modules/expenses/table-history';
import { listRecentCardTransactions } from '@/modules/transactions/queries';

type Database = Parameters<typeof listUserCards>[0] &
    Parameters<typeof listCategories>[0] &
    Parameters<typeof listRecentCardTransactions>[0];

/** What the history rows need besides the expenses: shared by the page and the create action. */
export async function loadExpenseRowContext(database: Database, userId: string) {
    const [cards, transactions, categories] = await Promise.all([
        listUserCards(database, userId),
        listRecentCardTransactions(database, userId),
        listCategories(database, userId),
    ]);
    return { cards, transactions, categories };
}

type RowContext = Awaited<ReturnType<typeof loadExpenseRowContext>> & {
    month: string;
    archived: boolean;
};

type Category = { id: string; name: string };

/** The history table row of one ledger entry, as plain data. */
export function expenseRowData(
    { entry }: ExpenseTableRecord,
    { month, categories }: { month: string; categories: Category[] },
): ReturnType<typeof mapExpenseTableRow> {
    return mapExpenseTableRow(
        entry,
        month,
        categories.find((category) => category.id === entry.categoryId)?.name ?? 'Sem categoria',
    );
}

function invoiceHref(invoice: { cardId: string; period: string }) {
    return `/cards/${encodeURIComponent(invoice.cardId)}/invoices/${invoice.period}`;
}

/** History table rows of the month, with their row actions. */
export function buildExpenseRows(
    records: ExpenseTableRecord[],
    { month, archived, cards, transactions, categories }: RowContext,
): ExpenseTableRow[] {
    return records.map((record) => {
        const row = expenseRowData(record, { month, categories });
        const { entry, expense } = record;
        if (!expense) {
            // An imported card purchase: it lives in its invoice.
            return {
                ...row,
                actions: entry.invoice ? (
                    <Link key={row.id} href={invoiceHref(entry.invoice)}>
                        Ver fatura
                    </Link>
                ) : null,
            };
        }
        return {
            ...row,
            actions: (
                <ExpenseRowActions
                    key={row.id}
                    row={row}
                    archived={archived}
                    // A card purchase is paid with its invoice, not on its own.
                    settleable={entry.invoice === null}
                    expense={{
                        id: expense.id,
                        description: expense.description,
                        amountInCents: expense.amountInCents.toString(),
                        type: expense.type,
                        paymentMethod: expense.paymentMethod,
                        date: expense.date?.toISOString().slice(0, 10) ?? '',
                        firstDueDate: (expense.date ?? expense.createdAt).toISOString().slice(0, 10),
                        installments: expense.installments,
                        endsOn: expense.endsOn?.toISOString().slice(0, 10) ?? '',
                        categoryId: expense.categoryId ?? '',
                        cardId: expense.cardId ?? '',
                    }}
                    cards={cards}
                    categories={categories.map(({ id, name }) => ({ id, name }))}
                    occurrences={expense.occurrences.map((item) => ({
                        month: item.dueMonth.toISOString().slice(0, 7),
                        status: item.status,
                        actualAmountInCents: item.actualAmountInCents?.toString() ?? null,
                    }))}
                    additionalActions={
                        <>
                            {entry.invoice && <Link href={invoiceHref(entry.invoice)}>Ver fatura</Link>}
                            {!archived &&
                                expense.paymentMethod === 'CREDIT' &&
                                expense.cardId &&
                                !expense.linkedTransactionId && (
                                    <LinkImportedTransactionForm
                                        expenseId={expense.id}
                                        transactions={transactions
                                            .filter((transaction) => transaction.cardId === expense.cardId)
                                            .map((transaction) => ({
                                                id: transaction.id,
                                                description: transaction.description,
                                                amountInCents: transaction.amountInCents.toString(),
                                            }))}
                                    />
                                )}
                            {expense.linkedTransactionId && <small>Vinculada à compra importada</small>}
                        </>
                    }
                />
            ),
        };
    });
}
