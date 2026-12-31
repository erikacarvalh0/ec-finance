import type { Prisma, PrismaClient } from '@prisma/client';
import { incomeOccursIn, incomesInRangeWhere, repeatsMonthly } from './recurrence';
import { rangeLength } from '@/lib/month-range';
import { addMonthsClamped, monthIndex, periodStart, shiftPeriod } from '@/lib/period';

const PAGE_SIZES = [10, 25, 50];
const DEFAULT_PAGE_SIZE = 25;
export type HistoryQuery = {
    type?: 'RECURRING' | 'OTHER';
    search?: string;
    /** The month on screen (YYYY-MM), or the first one with `until`. */
    month: string;
    /** The last month, to see several from `month` on. */
    until?: string;
    categoryId?: string;
    archived: boolean;
    page?: string;
    /** Rows per page: one of PAGE_SIZES. */
    size?: string;
};

export function incomeHistoryWhere(userId: string, filters: HistoryQuery): Prisma.IncomeWhereInput {
    if (!userId.trim()) throw new Error('Authenticated user ID is required');
    const { type, search, month, categoryId, archived } = filters;
    const end = addMonthsClamped(periodStart(filters.until ?? month), 1);
    return {
        userId,
        archivedAt: archived ? { not: null } : null,
        ...(type ? { type } : {}),
        ...(categoryId ? { categoryId } : {}),
        AND: [
            ...(search
                ? [
                      {
                          OR: [
                              { description: { contains: search, mode: 'insensitive' as const } },
                              { responsible: { contains: search, mode: 'insensitive' as const } },
                          ],
                      },
                  ]
                : []),
            // A salary or recurring income shows in every month it repeats, like a fixed expense.
            incomesInRangeWhere(periodStart(month), end),
        ],
    };
}

/** What the history reads of each income besides its own fields: what was recorded for its months. */
export const incomeHistoryInclude = {
    occurrences: { select: { dueMonth: true, status: true, actualAmountInCents: true } },
} satisfies Prisma.IncomeInclude;

export type IncomeHistoryRecord = Prisma.IncomeGetPayload<{ include: typeof incomeHistoryInclude }>;

/** An income in one of the months it counts in: a recurring one has an entry for each. */
export type IncomeHistoryEntry = {
    income: IncomeHistoryRecord;
    month: string;
    date: Date;
    status: IncomeHistoryRecord['occurrences'][number]['status'];
    /** What came in, when it was not the planned amount. */
    amountInCents: bigint;
};

/**
 * The incomes month by month, as the month ledger counts them: received unless
 * something else was recorded for the month. One month goes oldest first, like
 * the expenses table; over several, what is recent comes first.
 */
export function incomeHistoryEntries(
    incomes: readonly IncomeHistoryRecord[],
    { month: first, until }: Pick<HistoryQuery, 'month' | 'until'>,
): IncomeHistoryEntry[] {
    const months = Array.from({ length: rangeLength({ from: first, to: until ?? first }) }, (_, index) =>
        shiftPeriod(first, index),
    );
    const entries = incomes.flatMap((income) => {
        const start = income.date ?? income.createdAt;
        return months
            .filter((month) => incomeOccursIn(income, periodStart(month)))
            .map((month) => {
                const recorded = income.occurrences.find((item) => item.dueMonth.toISOString().startsWith(month));
                const status = recorded?.status ?? 'SETTLED';
                return {
                    income,
                    month,
                    date: repeatsMonthly(income.type)
                        ? addMonthsClamped(start, monthIndex(periodStart(month)) - monthIndex(start))
                        : start,
                    status,
                    amountInCents:
                        (status === 'SETTLED' ? recorded?.actualAmountInCents : null) ?? income.amountInCents,
                };
            });
    });
    entries.sort(
        (a, b) =>
            a.date.getTime() - b.date.getTime() ||
            a.income.createdAt.getTime() - b.income.createdAt.getTime() ||
            a.income.id.localeCompare(b.income.id),
    );
    return until ? entries.reverse() : entries;
}

/** The sum of the entries; those marked as not received are left out. */
export function totalIncomeEntries(entries: readonly IncomeHistoryEntry[]) {
    const counted = entries.filter(({ status }) => status !== 'CANCELED');
    return {
        totalInCents: counted.reduce((sum, { amountInCents }) => sum + amountInCents, BigInt(0)),
        count: counted.length,
        left: entries.length - counted.length,
        /** The month of each one in the sum. */
        months: counted.map(({ month }) => month),
    };
}

/** One page of the history, and the total of every page. */
export async function getPagedIncomeHistory(db: Pick<PrismaClient, 'income'>, userId: string, filters: HistoryQuery) {
    const incomes = await db.income.findMany({
        where: incomeHistoryWhere(userId, filters),
        include: incomeHistoryInclude,
    });
    const all = incomeHistoryEntries(incomes, filters);
    const size = PAGE_SIZES.find((option) => String(option) === filters.size) ?? DEFAULT_PAGE_SIZE;
    const total = all.length;
    const pages = Math.ceil(total / size);
    const requested = Number(filters.page);
    const page = Math.min(Math.max(1, pages), Number.isSafeInteger(requested) && requested > 0 ? requested : 1);
    return {
        entries: all.slice((page - 1) * size, page * size),
        total,
        pages,
        page,
        size,
        sum: totalIncomeEntries(all),
    };
}
