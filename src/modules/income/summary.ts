import type { PrismaClient } from '@prisma/client';
import { currentMonthStart } from '@/lib/local-date';
import { incomesInRangeWhere, spreadIncomes, type IncomeType } from './recurrence';

type Entry = { amountInCents: bigint; date: Date | null; createdAt: Date; type: IncomeType; endsOn?: Date | null };

/** Totals of the last six months: a salary or recurring income counts in every month it repeats. */
export function summarizeIncomes(entries: Entry[], now: Date) {
    const thisMonth = currentMonthStart(now);
    const from = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 5, 1));
    const totals = Array.from({ length: 6 }, () => BigInt(0));
    let count = 0;
    for (const { income, month } of spreadIncomes(entries, from, 6)) {
        const index = (month.getUTCFullYear() - from.getUTCFullYear()) * 12 + month.getUTCMonth() - from.getUTCMonth();
        totals[index] += income.amountInCents;
        if (index === 5) count++;
    }
    const total = totals[5];
    const previous = totals[4];
    return {
        total,
        average: (totals.reduce((sum, value) => sum + value, BigInt(0)) + BigInt(3)) / BigInt(6),
        variation: previous === BigInt(0) ? null : (Number(total - previous) / Number(previous)) * 100,
        count,
    };
}

export async function getIncomeSummary(database: Pick<PrismaClient, 'income'>, userId: string, now = new Date()) {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    const thisMonth = currentMonthStart(now);
    const from = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 5, 1));
    const to = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() + 1, 1));
    const entries = await database.income.findMany({
        where: {
            userId,
            // Archived entries left the history, so they leave the totals too.
            archivedAt: null,
            ...incomesInRangeWhere(from, to),
        },
        select: { amountInCents: true, date: true, createdAt: true, type: true, endsOn: true },
    });
    return summarizeIncomes(entries, now);
}
