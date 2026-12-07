import type { ExpenseTableRow } from '@/components/ExpenseTable';
import { ExpenseRowActions } from '@/components/ExpenseRowActions';
import { LinkImportedTransactionForm } from '@/components/cards/card-forms';
import { listUserCards } from '@/modules/cards/service';
import { listCategories } from '@/modules/categories/service';
import { listExpenseTableRecords, mapExpenseTableRows } from '@/modules/expenses/table-history';
import { listRecentCardTransactions } from '@/modules/transactions/queries';

type Database = Parameters<typeof listUserCards>[0] &
    Parameters<typeof listCategories>[0] &
    Parameters<typeof listRecentCardTransactions>[0];
type ExpenseRecord = Awaited<ReturnType<typeof listExpenseTableRecords>>[number];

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
    status?: 'PENDING' | 'SETTLED' | 'CANCELED';
    archived: boolean;
};

type Category = { id: string; name: string };

/** History table rows of one expense (one per due installment in `month`), as plain data. */
export function expenseRowData(
    expense: ExpenseRecord,
    { month, status, categories }: { month: string; status?: RowContext['status']; categories: Category[] },
): ReturnType<typeof mapExpenseTableRows> {
    return mapExpenseTableRows(
        expense,
        month,
        status,
        categories.find((category) => category.id === expense.categoryId)?.name ?? 'Sem categoria',
    );
}

/** History table rows (one per due installment in `month`), with their row actions. */
export function buildExpenseRows(
    expenses: ExpenseRecord[],
    { month, status, archived, cards, transactions, categories }: RowContext,
): ExpenseTableRow[] {
    return expenses.flatMap((expense) =>
        expenseRowData(expense, { month, status, categories }).map((row) => ({
            ...row,
            actions: (
                <ExpenseRowActions
                    key={row.id}
                    row={row}
                    archived={archived}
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
        })),
    );
}
