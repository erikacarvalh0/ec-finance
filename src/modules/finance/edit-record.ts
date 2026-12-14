import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { expenseWithEndSchema } from './validation';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { withSerializableRetry } from '@/lib/serializable';
import { repeatsMonthly } from '@/modules/income/recurrence';

type Database = Pick<
    PrismaClient,
    'expense' | 'income' | 'expenseOccurrence' | 'incomeOccurrence' | 'category' | 'creditCard'
>;

const optionalEndDate = z.iso.date().nullable().optional();

const expenseEditSchema = expenseWithEndSchema;

const incomeEditSchema = z.discriminatedUnion('type', [
    // A salary repeats every month like a recurring income (see income/recurrence), so it can end too.
    z
        .object({
            type: z.literal('SALARY'),
            amountInCents: z
                .string()
                .regex(/^[1-9]\d*$/)
                .max(18),
            description: z.string().trim().min(1).max(255).optional(),
            date: z.iso.date().optional(),
            categoryId: z.string().trim().min(1).nullable().optional(),
            endsOn: optionalEndDate,
        })
        .refine((data) => !data.endsOn || !data.date || data.endsOn >= data.date, {
            path: ['endsOn'],
            message: 'End date must not precede the start date',
        }),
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
    return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function requireValidAmount(value: string): bigint {
    const cents = BigInt(value);

    if (cents > BigInt('9223372036854775807')) {
        throw new ValidationError('Amount exceeds the supported range');
    }

    return cents;
}

// Serializable: the "no settled occurrences" check and the update must not
// interleave with a concurrent settlement (updateForecastOccurrence).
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
    const amountInCents = requireValidAmount(data.amountInCents);
    const existing = await database.expense.findFirst({
        where: { id: expenseId, userId },
        select: { id: true, type: true, installments: true, source: true, cardId: true, amountInCents: true },
    });

    if (!existing) {
        throw new NotFoundError('Record not found');
    }
    // An imported purchase is one charge on its card's invoice: card and payment stay; a refund keeps its sign.
    const imported = existing.source === 'IMPORTED';
    const signedAmount = imported && existing.amountInCents < BigInt(0) ? -amountInCents : amountInCents;

    const settledCount = await database.expenseOccurrence.count({
        where: {
            expenseId,
            userId,
            status: 'SETTLED',
        },
    });

    if (settledCount > 0) {
        throw new ConflictError('Settled occurrences prevent editing');
    }

    if (data.categoryId) {
        const category = await database.category.findFirst({
            where: { id: data.categoryId, userId, type: 'EXPENSE' },
            select: { id: true },
        });

        if (!category) {
            throw new NotFoundError('Category not found');
        }
    }

    if (
        !imported &&
        data.cardId &&
        !(await database.creditCard.findFirst({ where: { id: data.cardId, userId }, select: { id: true } }))
    ) {
        throw new NotFoundError('Card not found');
    }
    return database.expense.update({
        where: { id: expenseId, userId },
        data: {
            description: data.description,
            amountInCents: signedAmount,
            type: data.type,
            date: toDate(data.date),
            categoryId: data.categoryId ?? null,
            endsOn: toDate(data.endsOn),
            ...(imported
                ? {}
                : {
                      paymentMethod: data.paymentMethod,
                      installments: data.installments,
                      cardId: data.paymentMethod === 'CREDIT' ? (data.cardId ?? null) : null,
                  }),
        },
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
    const amountInCents = requireValidAmount(data.amountInCents);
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

    if (
        data.type !== 'SALARY' &&
        data.categoryId &&
        !(await database.category.findFirst({
            where: { id: data.categoryId, userId, type: 'INCOME' },
            select: { id: true },
        }))
    )
        throw new NotFoundError('Category not found');

    const salaryCategory =
        data.type === 'SALARY'
            ? await database.category.upsert({
                  where: { userId_type_name: { userId, type: 'INCOME', name: 'Salário' } },
                  create: { userId, type: 'INCOME', name: 'Salário' },
                  update: {},
                  select: { id: true },
              })
            : null;
    return database.income.update({
        where: { id: incomeId, userId },
        data: {
            amountInCents,
            type: data.type,
            ...(salaryCategory
                ? { categoryId: salaryCategory.id }
                : data.categoryId !== undefined
                  ? { categoryId: data.categoryId }
                  : {}),
            responsible: data.type === 'RECURRING' ? (data.responsible ?? null) : null,
            ...(data.description !== undefined ? { description: data.description } : {}),
            ...(data.date !== undefined ? { date: toDate(data.date) } : {}),
            endsOn: repeatsMonthly(data.type) ? toDate(data.endsOn) : null,
        },
    });
}

const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth();
const monthStart = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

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
                if (
                    data.type === 'RECURRING' &&
                    data.categoryId &&
                    !(await tx.category.findFirst({
                        where: { id: data.categoryId, userId, type: 'INCOME' },
                        select: { id: true },
                    }))
                ) {
                    throw new NotFoundError('Category not found');
                }

                const previous = await tx.income.findFirstOrThrow({ where: { id: incomeId, userId } });
                await tx.income.update({
                    where: { id: incomeId, userId },
                    // The last day of the month before the change: that month still has the old amount.
                    data: { endsOn: new Date(monthStart(from).getTime() - 86400000) },
                });
                const created = await tx.income.create({
                    data: {
                        userId,
                        type: data.type,
                        amountInCents: requireValidAmount(data.amountInCents),
                        // A salary keeps its "Salário" category.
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
                    where: { incomeId, userId, dueMonth: { gte: monthStart(from) } },
                    data: { incomeId: created.id },
                });
                return { income: { id: incomeId, archivedAt: existing.archivedAt }, createdId: created.id };
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}
