import Link from 'next/link';
import type { ExpenseTableRow } from '@/components/ExpenseTable';
import { ExpenseRowActions } from '@/components/ExpenseRowActions';
import { listUserCards } from '@/modules/cards/service';
import { listCategories } from '@/modules/categories/service';
import { chargesOnce, repeatsEveryMonth } from '@/modules/ledger/charges';
import { periodKey } from '@/lib/period';
import { mapExpenseTableRow, type ExpenseTableRecord } from '@/modules/expenses/table-history';

type Database = Parameters<typeof listUserCards>[0] & Parameters<typeof listCategories>[0];

/** What the history rows need besides the expenses: shared by the page and the create action. */
export async function loadExpenseRowContext(database: Database, userId: string) {
    const [cards, categories] = await Promise.all([listUserCards(database, userId), listCategories(database, userId)]);
    return { cards, categories };
}

type RowContext = Awaited<ReturnType<typeof loadExpenseRowContext>> & {
    archived: boolean;
};

type Category = { id: string; name: string; color?: string };

/** The history table row of one ledger entry, as plain data. */
export function expenseRowData(
    { entry, month }: ExpenseTableRecord,
    { categories }: { categories: Category[] },
): ReturnType<typeof mapExpenseTableRow> {
    const category = categories.find((item) => item.id === entry.categoryId);
    return mapExpenseTableRow(entry, month, category?.name ?? 'Sem categoria', category?.color);
}

function invoiceHref(invoice: { cardId: string; period: string }) {
    return `/cards/${encodeURIComponent(invoice.cardId)}/invoices/${invoice.period}`;
}

const occurrencesOf = (expense: NonNullable<ExpenseTableRecord['expense']>) =>
    expense.occurrences.map((item) => ({
        month: item.dueMonth.toISOString().slice(0, 7),
        status: item.status,
        actualAmountInCents: item.actualAmountInCents?.toString() ?? null,
    }));

/** History table rows, with their row actions. */
export function buildExpenseRows(
    records: ExpenseTableRecord[],
    { archived, cards, categories }: RowContext,
): ExpenseTableRow[] {
    // Shared by the rows: over several months, each object is sent to the browser once.
    const choices = categories.map(({ id, name }) => ({ id, name }));
    const marks = new Map<string, ReturnType<typeof occurrencesOf>>();
    const marksOf = (expense: Parameters<typeof occurrencesOf>[0]) => {
        const known = marks.get(expense.id) ?? occurrencesOf(expense);
        marks.set(expense.id, known);
        return known;
    };
    return records.map((record) => {
        const row = expenseRowData(record, { categories });
        const { entry, expense, month } = record;
        if (!expense) return { ...row, actions: null };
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
                        // An expense that repeats is edited from this month on: its date here is this month's.
                        ...(repeatsEveryMonth(expense)
                            ? {
                                  date: entry.chargeDate.toISOString().slice(0, 10),
                                  from: { month, chargeMonth: periodKey(entry.chargeDate) },
                              }
                            : { date: expense.date?.toISOString().slice(0, 10) ?? '' }),
                        ...(chargesOnce(expense)
                            ? {}
                            : { archiveFrom: { month, chargeMonth: periodKey(entry.chargeDate) } }),
                        startsOn: expense.startsOn?.toISOString().slice(0, 10),
                        firstDueDate: (expense.date ?? expense.createdAt).toISOString().slice(0, 10),
                        installments: expense.installments,
                        endsOn: expense.endsOn?.toISOString().slice(0, 10) ?? '',
                        categoryId: expense.categoryId ?? '',
                        cardId: expense.cardId ?? '',
                        imported: expense.source === 'IMPORTED',
                    }}
                    cards={cards}
                    categories={choices}
                    occurrences={marksOf(expense)}
                    additionalActions={entry.invoice && <Link href={invoiceHref(entry.invoice)}>Ver fatura</Link>}
                />
            ),
        };
    });
}
