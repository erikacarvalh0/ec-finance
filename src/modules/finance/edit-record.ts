import { Prisma, type Expense, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { expenseWithEndSchema } from './validation';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { withSerializableRetry } from '@/lib/serializable';
import { repeatsMonthly } from '@/modules/income/recurrence';
import { requireRoom } from '@/lib/account-limits';
import { parseCents } from '@/lib/money';
import {
    addMonthsClamped,
    clampedDay,
    monthFromIndex,
    monthIndex,
    PERIOD,
    periodIndex,
    periodStart,
    utcDate,
} from '@/lib/period';
import { chargeAt, chargeStart, repeatsEveryMonth } from '@/modules/ledger/charges';
import { requireOwnedCard } from '@/modules/cards/ownership';
import { requireOwnedCategory } from '@/modules/categories/ownership';

type Database = Pick<
    PrismaClient,
    'expense' | 'income' | 'expenseOccurrence' | 'incomeOccurrence' | 'category' | 'creditCard'
>;

const DAY = 24 * 60 * 60 * 1000;
const isoDate = (date: Date) => date.toISOString().slice(0, 10);

const optionalEndDate = z.iso.date().nullable().optional();

/**
 * `from`: the month the edit applies from, for an expense that repeats every
 * month. `month` is the month on screen; `chargeMonth` the month of that
 * charge's own date (a card purchase can be from before its invoice's month).
 */
const expenseEditSchema = expenseWithEndSchema.safeExtend({
    from: z
        .object({ month: z.string().regex(PERIOD), chargeMonth: z.string().regex(PERIOD) })
        // An invoice counts at most two months after the purchase.
        .refine(({ month, chargeMonth }) => {
            const distance = periodIndex(month) - periodIndex(chargeMonth);
            return distance >= 0 && distance <= 2;
        })
        .optional(),
});

const incomeEditSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('OTHER'),
        amountInCents: z
            .string()
            .regex(/^[1-9]\d*$/)
            .max(18),
        description: z.string().trim().min(1).max(255).optional(),
        date: z.iso.date().optional(),
        categoryId: z.string().trim().min(1).nullable().optional(),
        endsOn: z.null().optional(),
    }),
    z
        .object({
            type: z.literal('RECURRING'),
            amountInCents: z
                .string()
                .regex(/^[1-9]\d*$/)
                .max(18),
            categoryId: z.string().trim().min(1).nullable().optional(),
            responsible: z.string().trim().min(1).max(150).optional(),
            description: z.string().trim().min(1).max(255),
            date: z.iso.date(),
            endsOn: optionalEndDate,
        })
        .refine((data) => !data.endsOn || data.endsOn >= data.date, {
            path: ['endsOn'],
            message: 'End date must not precede the start date',
        }),
]);

function toDate(value: string | null | undefined): Date | null {
    return value ? utcDate(value) : null;
}

/**
 * Edits an expense. One that repeats every month changes from `input.from` on,
 * and the months before keep what they had: the expense ends in the month
 * before, and a new one with the edited fields goes on from there, taking the
 * paid and canceled marks of its months. In the expense's first month there is
 * nothing to keep, and it is edited in place, like any other expense.
 *
 * Paid months never block an edit, and stay paid. Returns the expense that has
 * the edited fields (the new one when it was split).
 *
 * Serializable: the marks must not change between being read and moved
 * (updateForecastOccurrence).
 */
export async function updateOwnedExpense(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    expenseId: string,
    input: z.input<typeof expenseEditSchema>,
) {
    return withSerializableRetry(() =>
        database.$transaction((tx) => applyExpenseUpdate(tx, userId, expenseId, input), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        }),
    );
}

type ExpenseEdit = z.output<typeof expenseEditSchema>;

/** The date an edited expense is stored with, given the month it counts from (null: its own date). */
function editedDate(existing: Expense, data: ExpenseEdit, from: Date | null, chargeMonth: Date) {
    if (!from) return toDate(data.date);
    const start = chargeStart(existing);
    const repeated = repeatsEveryMonth(existing);
    // What the form showed: the charge of the edited month, or the purchase's own date.
    const shown = repeated ? addMonthsClamped(start, monthIndex(chargeMonth) - monthIndex(start)) : start;
    const chosen = toDate(data.date) ?? shown;
    const unchanged = isoDate(chosen) === isoDate(shown);
    // Kept as it was, so a charge on the 31st edited in February does not move to the 28th.
    if (unchanged && (!repeated || repeatsEveryMonth({ ...data, source: existing.source }))) return start;
    // Never before the month the edit applies from.
    return monthIndex(chosen) < monthIndex(from) ? clampedDay(from, chosen.getUTCDate()) : chosen;
}

async function applyExpenseUpdate(
    database: Database,
    userId: string,
    expenseId: string,
    input: z.input<typeof expenseEditSchema>,
) {
    if (!userId.trim() || !expenseId.trim()) {
        throw new Error('Authenticated owner and record ID are required');
    }

    const data = expenseEditSchema.parse(input);
    const amountInCents = parseCents(data.amountInCents);
    const existing = await database.expense.findFirst({ where: { id: expenseId, userId } });

    if (!existing) {
        throw new NotFoundError('Record not found');
    }
    // An imported purchase is one charge on its card's invoice: card and payment stay; a refund keeps its sign.
    const imported = existing.source === 'IMPORTED';
    const signedAmount = imported && existing.amountInCents < BigInt(0) ? -amountInCents : amountInCents;

    if (data.categoryId) {
        await requireOwnedCategory(database, userId, data.categoryId, 'EXPENSE');
    }

    if (!imported && data.cardId) await requireOwnedCard(database, userId, data.cardId);

    const start = chargeStart(existing);
    const firstMonth = Math.max(monthIndex(start), existing.startsOn ? monthIndex(existing.startsOn) : 0);
    const chargeMonth = data.from ? periodStart(data.from.chargeMonth) : monthFromIndex(firstMonth);
    const fields = {
        description: data.description,
        amountInCents: signedAmount,
        type: data.type,
        categoryId: data.categoryId ?? null,
        endsOn: toDate(data.endsOn),
        ...(imported
            ? {}
            : {
                  paymentMethod: data.paymentMethod,
                  installments: data.installments,
                  cardId: data.paymentMethod === 'CREDIT' ? (data.cardId ?? null) : null,
              }),
    };
    const newAmount = signedAmount !== existing.amountInCents;

    if (data.from && repeatsEveryMonth(existing) && monthIndex(chargeMonth) > firstMonth) {
        if (!chargeAt(existing, monthIndex(chargeMonth) - monthIndex(start))) {
            throw new ValidationError('The expense does not charge in this month');
        }
        // Off the card, it is paid in the month on screen; the purchase may be from the month before.
        const from = data.paymentMethod === 'CREDIT' ? chargeMonth : periodStart(data.from.month);
        await requireRoom(database, userId, 'expense');
        await database.expense.update({
            where: { id: expenseId, userId },
            data: { endsOn: new Date(chargeMonth.getTime() - DAY) },
        });
        const created = await database.expense.create({
            data: {
                userId,
                ...fields,
                paymentMethod: data.paymentMethod,
                date: editedDate(existing, data, from, chargeMonth),
                startsOn: from,
                archivedAt: existing.archivedAt,
            },
        });
        await database.expenseOccurrence.updateMany({
            where: { expenseId, userId, dueMonth: { gte: chargeMonth } },
            data: { expenseId: created.id, ...(newAmount ? { actualAmountInCents: null } : {}) },
        });
        return created;
    }

    const date = editedDate(existing, data, existing.startsOn, chargeMonth);
    const updated = await database.expense.update({
        where: { id: expenseId, userId },
        data: {
            ...fields,
            date,
            // The next imports respect the user's choice (see expenses/fixed.ts).
            ...(imported && data.type !== existing.type ? { fixedByUser: true } : {}),
        },
    });
    await keepMarks(database, existing, updated, newAmount);
    return updated;
}

/**
 * The paid marks of an expense edited in place: with a new amount, they take
 * it; when a one-off or installment purchase moves to another month, they move
 * with it.
 */
async function keepMarks(database: Database, before: Expense, after: Expense, newAmount: boolean) {
    const where = { expenseId: before.id, userId: before.userId };
    if (newAmount) {
        await database.expenseOccurrence.updateMany({ where, data: { actualAmountInCents: null } });
    }
    const moved = monthIndex(chargeStart(after)) - monthIndex(chargeStart(before));
    if (moved === 0 || repeatsEveryMonth(before) || repeatsEveryMonth(after)) return;
    const marks = await database.expenseOccurrence.findMany({ where });
    if (marks.length === 0) return;
    // Written again, not updated one by one: two marks cannot share a month, even for a moment.
    await database.expenseOccurrence.deleteMany({ where });
    await database.expenseOccurrence.createMany({
        data: marks.map((mark) => ({ ...mark, dueMonth: monthFromIndex(monthIndex(mark.dueMonth) + moved) })),
    });
}

export async function updateOwnedIncome(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    incomeId: string,
    input: z.input<typeof incomeEditSchema>,
) {
    return withSerializableRetry(() =>
        database.$transaction((tx) => applyIncomeUpdate(tx, userId, incomeId, input), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        }),
    );
}

async function applyIncomeUpdate(
    database: Database,
    userId: string,
    incomeId: string,
    input: z.input<typeof incomeEditSchema>,
) {
    if (!userId.trim() || !incomeId.trim()) {
        throw new Error('Authenticated owner and record ID are required');
    }

    const data = incomeEditSchema.parse(input);
    const amountInCents = parseCents(data.amountInCents);
    const existing = await database.income.findFirst({
        where: { id: incomeId, userId },
        select: { id: true, type: true },
    });

    if (!existing) {
        throw new NotFoundError('Record not found');
    }

    const settledCount = await database.incomeOccurrence.count({
        where: {
            incomeId,
            userId,
            status: 'SETTLED',
        },
    });

    if (settledCount > 0) {
        throw new ConflictError('Settled occurrences prevent editing');
    }

    if (data.categoryId) await requireOwnedCategory(database, userId, data.categoryId, 'INCOME');

    return database.income.update({
        where: { id: incomeId, userId },
        data: {
            amountInCents,
            type: data.type,
            ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
            responsible: data.type === 'RECURRING' ? (data.responsible ?? null) : null,
            ...(data.description !== undefined ? { description: data.description } : {}),
            ...(data.date !== undefined ? { date: toDate(data.date) } : {}),
            endsOn: repeatsMonthly(data.type) ? toDate(data.endsOn) : null,
        },
    });
}

/**
 * Changes a recurring income from `effectiveFrom` on (e.g. a raise), keeping
 * the months before it as they were: the income ends in the month before, and
 * a new recurring income with the edited fields starts on `effectiveFrom`.
 * Occurrences (paid/pending marks) from that month on move to the new income.
 *
 * When `effectiveFrom` is in the income's first month (or earlier) there is
 * nothing to keep, and the whole income is edited (updateOwnedIncome).
 */
export async function changeOwnedIncomeFrom(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    incomeId: string,
    input: z.input<typeof incomeEditSchema>,
    effectiveFrom: string,
): Promise<{ income: { id: string; archivedAt: Date | null }; createdId: string | null }> {
    return withSerializableRetry(() =>
        database.$transaction(
            async (tx) => {
                if (!userId.trim() || !incomeId.trim()) {
                    throw new Error('Authenticated owner and record ID are required');
                }
                const from = toDate(z.iso.date().parse(effectiveFrom))!;
                const data = incomeEditSchema.parse(input);
                const existing = await tx.income.findFirst({
                    where: { id: incomeId, userId },
                    select: {
                        id: true,
                        type: true,
                        date: true,
                        createdAt: true,
                        endsOn: true,
                        archivedAt: true,
                    },
                });
                if (!existing) throw new NotFoundError('Record not found');

                const start = existing.date ?? existing.createdAt;
                if (
                    !repeatsMonthly(existing.type) ||
                    data.type !== existing.type ||
                    monthIndex(from) <= monthIndex(start)
                ) {
                    return { income: await applyIncomeUpdate(tx, userId, incomeId, input), createdId: null };
                }
                if (existing.endsOn && monthIndex(existing.endsOn) < monthIndex(from)) {
                    throw new ValidationError('The recurrence ends before the change date');
                }
                if (data.endsOn && data.endsOn < effectiveFrom) {
                    throw new ValidationError('End date must not precede the change date');
                }
                if (data.type === 'RECURRING' && data.categoryId) {
                    await requireOwnedCategory(tx, userId, data.categoryId, 'INCOME');
                }

                await requireRoom(tx, userId, 'income');
                const previous = await tx.income.findFirstOrThrow({ where: { id: incomeId, userId } });
                await tx.income.update({
                    where: { id: incomeId, userId },
                    // The last day of the month before the change: that month still has the old amount.
                    data: { endsOn: new Date(monthFromIndex(monthIndex(from)).getTime() - 86400000) },
                });
                const created = await tx.income.create({
                    data: {
                        userId,
                        type: data.type,
                        amountInCents: parseCents(data.amountInCents),
                        categoryId:
                            data.type === 'RECURRING' && data.categoryId !== undefined
                                ? data.categoryId
                                : previous.categoryId,
                        responsible: data.type === 'RECURRING' ? (data.responsible ?? previous.responsible) : null,
                        description: data.description ?? previous.description,
                        date: from,
                        endsOn: data.endsOn !== undefined ? toDate(data.endsOn) : previous.endsOn,
                        archivedAt: previous.archivedAt,
                    },
                    select: { id: true },
                });
                await tx.incomeOccurrence.updateMany({
                    where: { incomeId, userId, dueMonth: { gte: monthFromIndex(monthIndex(from)) } },
                    data: { incomeId: created.id },
                });
                return { income: { id: incomeId, archivedAt: existing.archivedAt }, createdId: created.id };
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}
