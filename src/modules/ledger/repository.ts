import type { PrismaClient } from '@prisma/client';
import { incomesInRangeWhere } from '@/modules/income/recurrence';
import { buildLedger, MAX_LEDGER_MONTHS, totalLedgerMonth, type LedgerMonth } from './build';
import { monthFromIndex, monthIndex, periodKey } from './charges';

export type LedgerDatabase = Pick<
    PrismaClient,
    'creditCard' | 'expense' | 'transaction' | 'income' | 'expenseOccurrence' | 'incomeOccurrence' | 'invoicePayment'
>;

export interface LedgerOptions {
    /** Only expenses of this category ('uncategorized' for none); incomes are left out. */
    categoryId?: string;
    /** Only expenses of this card; incomes are left out. */
    cardId?: string;
    /** Archived expenses instead of active ones (no incomes or imported purchases). */
    archived?: boolean;
}

/**
 * A purchase is due at most two months after it happens (it can fall in the next
 * invoice, which can be due the month after): look that far back for one-offs.
 */
const LOOKBACK_MONTHS = 3;

/** The ledger of `count` months from the month of `from` (see build.ts). */
export async function getUserLedger(
    database: LedgerDatabase,
    userId: string,
    from: Date,
    count: number,
    options: LedgerOptions = {},
): Promise<LedgerMonth[]> {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    if (!Number.isInteger(count) || count < 1 || count > MAX_LEDGER_MONTHS || Number.isNaN(from.getTime())) {
        throw new Error('Invalid ledger window');
    }
    if (options.categoryId !== undefined && !options.categoryId.trim()) throw new Error('Invalid ledger category');
    if (options.cardId !== undefined && !options.cardId.trim()) throw new Error('Invalid ledger card');

    const first = monthIndex(from);
    const start = monthFromIndex(first);
    const end = monthFromIndex(first + count);
    const lookback = monthFromIndex(first - LOOKBACK_MONTHS);
    const archived = options.archived === true;
    const startedBeforeEnd = { OR: [{ date: { lt: end } }, { date: null, createdAt: { lt: end } }] };

    const [cards, expenses, transactions, incomes, expenseAdjustments, incomeAdjustments, invoicePayments] =
        await Promise.all([
            database.creditCard.findMany({
                where: { userId },
                select: {
                    id: true,
                    closingDay: true,
                    dueDay: true,
                    cycleHistory: { select: { untilPeriod: true, closingDay: true, dueDay: true } },
                },
            }),
            database.expense.findMany({
                where: {
                    userId,
                    archivedAt: archived ? { not: null } : null,
                    AND: [
                        startedBeforeEnd,
                        {
                            OR: [
                                { installments: { gt: 1 } },
                                { type: 'FIXED', OR: [{ endsOn: null }, { endsOn: { gte: lookback } }] },
                                { date: { gte: lookback } },
                                { date: null, createdAt: { gte: lookback } },
                            ],
                        },
                    ],
                },
                select: {
                    id: true,
                    description: true,
                    amountInCents: true,
                    paymentMethod: true,
                    type: true,
                    date: true,
                    createdAt: true,
                    installments: true,
                    endsOn: true,
                    cardId: true,
                    categoryId: true,
                    linkedTransactionId: true,
                },
            }),
            archived
                ? Promise.resolve([])
                : database.transaction.findMany({
                      where: { userId, occurredAt: { gte: lookback, lt: end } },
                      select: {
                          id: true,
                          description: true,
                          amountInCents: true,
                          occurredAt: true,
                          cardId: true,
                          categoryId: true,
                          isFixed: true,
                      },
                  }),
            archived
                ? Promise.resolve([])
                : database.income.findMany({
                      where: { userId, archivedAt: null, ...incomesInRangeWhere(start, end) },
                      select: {
                          id: true,
                          description: true,
                          amountInCents: true,
                          type: true,
                          date: true,
                          createdAt: true,
                          endsOn: true,
                          categoryId: true,
                      },
                  }),
            database.expenseOccurrence.findMany({
                where: { userId, dueMonth: { gte: start, lt: end } },
                select: { expenseId: true, dueMonth: true, status: true, actualAmountInCents: true },
            }),
            database.incomeOccurrence.findMany({
                where: { userId, dueMonth: { gte: start, lt: end } },
                select: { incomeId: true, dueMonth: true, status: true, actualAmountInCents: true },
            }),
            database.invoicePayment.findMany({
                // Invoices due in the window are those of its months and of the month before.
                where: { userId, period: { gte: periodKey(monthFromIndex(first - 1)), lt: periodKey(end) } },
                select: { cardId: true, period: true, amountInCents: true },
            }),
        ]);

    const months = buildLedger({
        from: start,
        count,
        cards,
        expenses,
        transactions,
        incomes,
        expenseAdjustments: expenseAdjustments.map(({ expenseId, ...rest }) => ({ sourceId: expenseId, ...rest })),
        incomeAdjustments: incomeAdjustments.map(({ incomeId, ...rest }) => ({ sourceId: incomeId, ...rest })),
        invoicePayments,
    });

    const { categoryId, cardId } = options;
    if (categoryId === undefined && cardId === undefined) return months;
    const category = categoryId === 'uncategorized' ? null : categoryId;
    return months.map((month) =>
        totalLedgerMonth({
            ...month,
            incomes: [],
            expenses: month.expenses.filter(
                (expense) =>
                    (categoryId === undefined || expense.categoryId === category) &&
                    (cardId === undefined || expense.cardId === cardId),
            ),
        }),
    );
}
