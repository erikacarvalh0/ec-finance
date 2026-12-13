import type { PrismaClient } from '@prisma/client';
import { currentMonthStart } from '@/lib/local-date';
import { incomeOccursIn, incomesInRangeWhere } from './recurrence';

type Entry = {
    amountInCents: bigint;
    date: Date | null;
    createdAt: Date;
    type: 'SALARY' | 'RECURRING' | 'OTHER';
    endsOn?: Date | null;
};

export function summarizeIncomeCharts(entries: Entry[], now: Date) {
    const thisMonth = currentMonthStart(now);
    const months = Array.from({ length: 6 }, (_, index) => ({
        date: new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 5 + index, 1)),
        cents: BigInt(0),
    }));
    const types = [
        { type: 'SALARY', name: 'Salário', color: '#08A99B', cents: BigInt(0) },
        { type: 'RECURRING', name: 'Recorrente', color: '#7628EA', cents: BigInt(0) },
        { type: 'OTHER', name: 'Eventual', color: '#3448EF', cents: BigInt(0) },
    ];
    // A salary or recurring income counts in every month it repeats (see recurrence).
    for (const entry of entries) {
        months.forEach((month, index) => {
            if (!incomeOccursIn(entry, month.date)) return;
            month.cents += entry.amountInCents;
            if (index === 5) {
                const type = types.find((item) => item.type === entry.type);
                if (type) type.cents += entry.amountInCents;
            }
        });
    }
    return { months, types, total: months[5].cents };
}

export async function getIncomeCharts(database: Pick<PrismaClient, 'income'>, userId: string, now = new Date()) {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    const thisMonth = currentMonthStart(now);
    const from = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 5, 1));
    const to = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() + 1, 1));
    const entries = await database.income.findMany({
        where: {
            userId,
            archivedAt: null,
            ...incomesInRangeWhere(from, to),
        },
        select: { amountInCents: true, date: true, createdAt: true, type: true, endsOn: true },
    });
    return summarizeIncomeCharts(entries, now);
}
