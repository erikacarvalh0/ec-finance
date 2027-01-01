import type { PrismaClient } from '@prisma/client';
import type { LedgerExpense } from '@/modules/ledger/build';
import { getUserLedger, type LedgerDatabase } from '@/modules/ledger/repository';
import { parseExpenseHistoryFilters, type ExpenseHistoryFilters } from './history';
import { currentMonth } from '@/lib/local-date';
import { formatCurrency } from '@/lib/money';
import { rangeLength } from '@/lib/month-range';
import { periodKey, periodStart } from '@/lib/period';
import { importedInstallment } from '@/modules/transactions/invoice-fields';

const labels = { PENDING: 'Pendente', SETTLED: 'Paga', CANCELED: 'Cancelada' } as const;
const methods: Record<string, string> = {
    PIX: 'Pix',
    CREDIT: 'Crédito',
    DEBIT: 'Débito',
    AUTOMATIC_DEBIT: 'Débito automático',
    OTHER: 'Outros',
};

/** One history table row: the ledger entry as plain, formatted data. */
const purchasedOn = (entry: LedgerExpense) => (entry.invoice ? entry.invoice.purchasedOn : entry.dueDate);

const brDate = (date: Date) => date.toISOString().slice(0, 10).split('-').reverse().join('/');

export function mapExpenseTableRow(
    entry: LedgerExpense,
    month: string,
    category: string,
    categoryColor?: string | null,
) {
    return {
        id: entry.key,
        /** The expense itself, for the bulk actions. */
        sourceId: entry.sourceId,
        month,
        /** The month of the charge itself: a card purchase can be from before its invoice's month. */
        chargeMonth: periodKey(entry.chargeDate),
        state: entry.status,
        /** Paid on its own (a card purchase is paid with its invoice). */
        settleable: entry.invoice === null,
        /** The card invoice that pays it, if any. */
        invoice: entry.invoice && { cardId: entry.invoice.cardId, period: entry.invoice.period },
        date: brDate(entry.dueDate),
        // A card purchase counts on its invoice's due date; anything else is bought and paid the same day.
        purchaseDate: brDate(entry.invoice ? entry.invoice.purchasedOn : entry.dueDate),
        description: entry.description,
        category,
        categoryColor: categoryColor ?? null,
        paymentMethod: methods[entry.paymentMethod] ?? entry.paymentMethod,
        installments:
            (entry.source === 'IMPORTED' && importedInstallment(entry.description)) ||
            entry.installmentNumber + '/' + entry.installmentCount,
        amount: formatCurrency(entry.status === 'SETTLED' ? entry.effectiveAmountInCents : entry.amountInCents),
        /** What it adds to the total, in cents: nothing once canceled. */
        countedInCents: entry.effectiveAmountInCents.toString(),
        status: labels[entry.status],
        imported: entry.source === 'IMPORTED',
    };
}

type Database = LedgerDatabase & Pick<PrismaClient, 'expense'>;

async function loadRecords(database: Pick<PrismaClient, 'expense'>, userId: string, ids: string[]) {
    if (ids.length === 0) return [];
    return database.expense.findMany({
        where: { userId, id: { in: ids } },
        include: { occurrences: { where: { userId } } },
    });
}

export type ExpenseTableRecord = {
    entry: LedgerExpense;
    /** The month it counts in (YYYY-MM). */
    month: string;
    /** The expense behind the entry (for its actions); null only if it vanished meanwhile. */
    expense: Awaited<ReturnType<typeof loadRecords>>[number] | null;
};

/**
 * The expense history of one month, or of several (`until`): exactly the
 * ledger's expenses of those months (manual and imported, card purchases in the
 * month their invoice is due), so the table always adds up to their total. `ids` narrows it to given
 * expenses (e.g. to render one just created with the page's filters).
 */
export async function listExpenseTableRecords(
    database: Database,
    userId: string,
    input: ExpenseHistoryFilters,
    { ids }: { ids?: string[] } = {},
): Promise<ExpenseTableRecord[]> {
    if (!userId.trim()) throw new Error('Authenticated user ID is required');
    const filters = parseExpenseHistoryFilters(input);
    const month = filters.month ?? currentMonth();
    const count = rangeLength({ from: month, to: filters.until ?? month });
    const months = await getUserLedger(database, userId, periodStart(month), count, {
        archived: filters.archived === true,
    });
    const search = filters.search?.toLocaleLowerCase('pt-BR');
    const matches = (entry: LedgerExpense) =>
        (!ids || ids.includes(entry.sourceId)) &&
        (!filters.type || (filters.type === 'FIXED') === entry.fixed) &&
        (!filters.paymentMethod || entry.paymentMethod === filters.paymentMethod) &&
        (!filters.categoryId || entry.categoryId === filters.categoryId) &&
        (!filters.status || entry.status === filters.status) &&
        (!search || entry.description.toLocaleLowerCase('pt-BR').includes(search));
    const entries = months.flatMap(({ period, expenses }) =>
        expenses.filter(matches).map((entry) => ({ entry, month: period })),
    );
    const sourceIds = [...new Set(entries.map(({ entry }) => entry.sourceId))];
    const records = new Map((await loadRecords(database, userId, sourceIds)).map((record) => [record.id, record]));
    // Oldest purchase first; a card purchase by its own date, not its invoice's due date.
    const sorted = entries.sort(
        (a, b) =>
            a.month.localeCompare(b.month) ||
            purchasedOn(a.entry).getTime() - purchasedOn(b.entry).getTime() ||
            a.entry.dueDate.getTime() - b.entry.dueDate.getTime() ||
            a.entry.key.localeCompare(b.entry.key),
    );
    // Over several months, what is recent comes first.
    if (filters.until) sorted.reverse();
    return sorted.map(({ entry, month }) => ({ entry, month, expense: records.get(entry.sourceId) ?? null }));
}
