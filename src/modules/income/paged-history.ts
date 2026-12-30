import type { Prisma, PrismaClient } from '@prisma/client';
import { incomesInRangeWhere } from './recurrence';
import { addMonthsClamped, isPeriod, periodStart } from '@/lib/period';

const PAGE_SIZES = [10, 25, 50];
const DEFAULT_PAGE_SIZE = 25;
export type HistoryQuery = {
    type?: 'RECURRING' | 'OTHER';
    search?: string;
    month?: string;
    categoryId?: string;
    archived: boolean;
    page?: string;
    /** Rows per page: one of PAGE_SIZES. */
    size?: string;
};

export function incomeHistoryWhere(userId: string, filters: HistoryQuery): Prisma.IncomeWhereInput {
    if (!userId.trim()) throw new Error('Authenticated user ID is required');
    const { type, search, month, categoryId, archived } = filters;
    const from = isPeriod(month) ? periodStart(month) : null;
    const to = from ? addMonthsClamped(from, 1) : null;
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
            ...(from && to ? [incomesInRangeWhere(from, to)] : []),
        ],
    };
}

/** What the history reads of each income besides its own fields: what was recorded for its months. */
export const incomeHistoryInclude = {
    occurrences: { select: { dueMonth: true, status: true } },
} satisfies Prisma.IncomeInclude;

export type IncomeHistoryRecord = Prisma.IncomeGetPayload<{ include: typeof incomeHistoryInclude }>;

/** Every income the filters find, whatever the page, with only what its total needs. */
export async function listIncomesToTotal(db: Pick<PrismaClient, 'income'>, userId: string, filters: HistoryQuery) {
    return db.income.findMany({
        where: incomeHistoryWhere(userId, filters),
        select: { amountInCents: true, type: true, date: true, createdAt: true, endsOn: true, ...incomeHistoryInclude },
    });
}

export async function getPagedIncomeHistory(db: Pick<PrismaClient, 'income'>, userId: string, filters: HistoryQuery) {
    const where = incomeHistoryWhere(userId, filters);
    const size = PAGE_SIZES.find((option) => String(option) === filters.size) ?? DEFAULT_PAGE_SIZE;
    const total = await db.income.count({ where });
    const pages = Math.ceil(total / size);
    const requested = Number(filters.page);
    const page = Math.min(Math.max(1, pages), Number.isSafeInteger(requested) && requested > 0 ? requested : 1);
    const incomes = await db.income.findMany({
        where,
        include: incomeHistoryInclude,
        // Oldest first, like the expenses table.
        orderBy: [{ date: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * size,
        take: size,
    });
    return { incomes, total, pages, page, size };
}
