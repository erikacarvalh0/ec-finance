import type { PrismaClient } from '@prisma/client';
import type { LedgerExpense } from '@/modules/ledger/build';
import { getUserLedger, type LedgerDatabase } from '@/modules/ledger/repository';
import { parseExpenseHistoryFilters, type ExpenseHistoryFilters } from './history';
import { currentMonth } from '@/lib/local-date';
import { formatCurrency } from '@/lib/money';

const labels = { PENDING: 'Pendente', SETTLED: 'Paga', CANCELED: 'Cancelada' } as const;
const methods: Record<string, string> = {
    PIX: 'Pix',
    CREDIT: 'Crédito',
    DEBIT: 'Débito',
    AUTOMATIC_DEBIT: 'Débito automático',
    OTHER: 'Outros',
};

/** One history table row: the ledger entry as plain, formatted data. */
export function mapExpenseTableRow(entry: LedgerExpense, month: string, category: string) {
    return {
        id: entry.key,
        month,
        state: entry.status,
        date: entry.dueDate.toISOString().slice(0, 10).split('-').reverse().join('/'),
        description: entry.description,
        category,
        paymentMethod: methods[entry.paymentMethod] ?? entry.paymentMethod,
        installments: entry.installmentNumber + '/' + entry.installmentCount,
        amount: formatCurrency(entry.status === 'SETTLED' ? entry.effectiveAmountInCents : entry.amountInCents),
        status: labels[entry.status],
        imported: entry.source === 'IMPORTED',
    };
}

type Database = LedgerDatabase & Pick<PrismaClient, 'expense'>;

async function loadManualRecords(database: Pick<PrismaClient, 'expense'>, userId: string, ids: string[]) {
    if (ids.length === 0) return [];
    return database.expense.findMany({
        where: { userId, id: { in: ids } },
        include: { occurrences: { where: { userId } } },
    });
}

export type ExpenseTableRecord = {
    entry: LedgerExpense;
    /** The manual expense behind the entry (for its actions), or null for an imported purchase. */
    expense: Awaited<ReturnType<typeof loadManualRecords>>[number] | null;
};

/**
 * The expense history of one month: exactly the ledger's expenses of that month
 * (manual and imported, card purchases in the month their invoice is due), so
 * the table always adds up to the month's total. `ids` narrows it to given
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
    const [ledger] = await getUserLedger(database, userId, new Date(month + '-01T00:00:00Z'), 1, {
        archived: filters.archived === true,
    });
    const search = filters.search?.toLocaleLowerCase('pt-BR');
    const entries = ledger.expenses.filter(
        (entry) =>
            (!ids || ids.includes(entry.sourceId)) &&
            (!filters.type || (filters.type === 'FIXED') === entry.fixed) &&
            (!filters.paymentMethod || entry.paymentMethod === filters.paymentMethod) &&
            (!filters.categoryId || entry.categoryId === filters.categoryId) &&
            (!filters.status || entry.status === filters.status) &&
            (!search || entry.description.toLocaleLowerCase('pt-BR').includes(search)),
    );
    const manualIds = [...new Set(entries.filter((e) => e.source === 'MANUAL').map((e) => e.sourceId))];
    const records = new Map((await loadManualRecords(database, userId, manualIds)).map((r) => [r.id, r]));
    return entries
        .sort((a, b) => b.dueDate.getTime() - a.dueDate.getTime() || a.key.localeCompare(b.key))
        .map((entry) => ({ entry, expense: entry.source === 'MANUAL' ? (records.get(entry.sourceId) ?? null) : null }));
}
