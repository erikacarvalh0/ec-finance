import type { Expense, Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireRoom } from '@/lib/account-limits';
import { ValidationError } from '@/lib/errors';
import { monthIndex, PERIOD, periodIndex } from '@/lib/period';
import { chargeAt, chargeStart } from '@/modules/ledger/charges';

/**
 * The month a change applies from. `month` is the month on screen;
 * `chargeMonth` the month of that charge's own date (a card purchase can be
 * from before its invoice's month).
 */
export const fromMonthSchema = z
    .object({ month: z.string().regex(PERIOD), chargeMonth: z.string().regex(PERIOD) })
    // An invoice counts at most two months after the purchase.
    .refine(({ month, chargeMonth }) => {
        const distance = periodIndex(month) - periodIndex(chargeMonth);
        return distance >= 0 && distance <= 2;
    });

/** The first month (see monthIndex) an expense charges in. */
export function firstChargeMonth(expense: Pick<Expense, 'date' | 'createdAt' | 'startsOn'>): number {
    return Math.max(monthIndex(chargeStart(expense)), expense.startsOn ? monthIndex(expense.startsOn) : 0);
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Splits an expense at `chargeMonth` (after its first month): it ends in the
 * month before, and `rest` goes on from there, with the paid and canceled marks
 * of its months. Call it in a serializable transaction.
 */
export async function splitExpense(
    database: Pick<PrismaClient, 'expense' | 'expenseOccurrence'>,
    expense: Expense,
    chargeMonth: Date,
    rest: Omit<Prisma.ExpenseUncheckedCreateInput, 'userId'>,
    marks: Prisma.ExpenseOccurrenceUncheckedUpdateManyInput = {},
) {
    const { id, userId } = expense;
    if (!chargeAt(expense, monthIndex(chargeMonth) - monthIndex(chargeStart(expense)))) {
        throw new ValidationError('The expense does not charge in this month');
    }
    await requireRoom(database, userId, 'expense');
    await database.expense.update({
        where: { id, userId },
        data: { endsOn: new Date(chargeMonth.getTime() - DAY) },
    });
    const created = await database.expense.create({ data: { ...rest, userId } });
    await database.expenseOccurrence.updateMany({
        where: { expenseId: id, userId, dueMonth: { gte: chargeMonth } },
        data: { ...marks, expenseId: created.id },
    });
    return created;
}
