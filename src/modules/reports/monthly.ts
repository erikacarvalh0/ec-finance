import { getUserLedger, type LedgerDatabase } from '@/modules/ledger/repository';

/**
 * Income, expense and net of `count` months from `start`, on a cash basis (see
 * modules/ledger). A category or card filter leaves incomes out.
 */
export async function getUserMonthlyCashflowReport(
    database: LedgerDatabase,
    userId: string,
    start: Date,
    count: number,
    categoryId?: string,
    cardId?: string,
) {
    const months = await getUserLedger(database, userId, start, count, { categoryId, cardId });
    return months.map((month) => ({
        period: month.period,
        incomeInCents: month.incomeTotalInCents,
        expenseInCents: month.expenseTotalInCents,
        netInCents: month.balanceInCents,
    }));
}
