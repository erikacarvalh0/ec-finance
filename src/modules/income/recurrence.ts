import type { Prisma } from '@prisma/client';

export type IncomeType = 'SALARY' | 'RECURRING' | 'OTHER';

/** A salary and a recurring income repeat every month from their date until `endsOn`; "eventual" ones happen once. */
export function repeatsMonthly(type: IncomeType) {
    return type === 'SALARY' || type === 'RECURRING';
}

export const REPEATING_TYPES: IncomeType[] = ['SALARY', 'RECURRING'];

const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth();

type Occurring = { type: IncomeType; date: Date | null; createdAt: Date; endsOn?: Date | null };

/** Whether the income counts in the month that starts at `month` (the forecast's rule, see forecast/schedule). */
export function incomeOccursIn(income: Occurring, month: Date) {
    const start = income.date ?? income.createdAt;
    const offset = monthIndex(month) - monthIndex(start);
    if (income.endsOn && monthIndex(month) > monthIndex(income.endsOn)) return false;
    return repeatsMonthly(income.type) ? offset >= 0 : offset === 0;
}

/**
 * Incomes that can occur in [from, to): started before `to`, and either dated
 * in the range or repeating and not ended before it. Pair with incomeOccursIn
 * to spread them over the months.
 */
export function incomesInRangeWhere(from: Date, to: Date): Prisma.IncomeWhereInput {
    return {
        AND: [
            { OR: [{ date: { lt: to } }, { date: null, createdAt: { lt: to } }] },
            {
                OR: [
                    { type: { in: REPEATING_TYPES }, OR: [{ endsOn: null }, { endsOn: { gte: from } }] },
                    { date: { gte: from } },
                    { date: null, createdAt: { gte: from } },
                ],
            },
        ],
    };
}
