import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { hasBillingCycle } from '@/modules/ledger/build';
import { chargeAt, chargeStart, paidOnItsOwn } from '@/modules/ledger/charges';
import { incomeOccursIn } from '@/modules/income/recurrence';
import { withSerializableRetry } from '@/lib/serializable';
import { requireRoom } from '@/lib/account-limits';
import { parseCents } from '@/lib/money';
import { currentDate } from '@/lib/local-date';
import { addMonthsClamped, monthIndex, periodStart, PERIOD } from '@/lib/period';

type Database = Pick<PrismaClient, 'expense' | 'income' | 'expenseOccurrence' | 'incomeOccurrence'>;

const updateSchema = z
    .object({
        month: z.string().regex(PERIOD),
        status: z.enum(['PENDING', 'SETTLED', 'CANCELED']),
        actualAmountInCents: z
            .string()
            .regex(/^(0|[1-9]\d*)$/)
            .max(18)
            .optional(),
    })
    .superRefine((data, context) => {
        if (data.status !== 'SETTLED' && data.actualAmountInCents !== undefined) {
            context.addIssue({
                code: 'custom',
                path: ['actualAmountInCents'],
                message: 'Only settled occurrences can have a recorded amount',
            });
        }
    });

export type OccurrenceUpdate = z.input<typeof updateSchema>;

// Serializable: the source must still schedule this month when the occurrence
// is written, and settling must not interleave with an edit of the source
// (updateOwnedExpense/updateOwnedIncome forbid edits once an occurrence is settled).
export async function updateForecastOccurrence(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    kind: 'expense' | 'income',
    sourceId: string,
    input: OccurrenceUpdate,
) {
    return withSerializableRetry(() =>
        database.$transaction((tx) => applyOccurrenceUpdate(tx, userId, kind, sourceId, input), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        }),
    );
}

async function applyOccurrenceUpdate(
    database: Database,
    userId: string,
    kind: 'expense' | 'income',
    sourceId: string,
    input: OccurrenceUpdate,
) {
    if (!userId.trim() || !sourceId.trim()) {
        throw new Error('Authenticated user and source are required');
    }

    const parsed = updateSchema.parse(input);
    const dueMonth = periodStart(parsed.month);

    // The month must be one the ledger charges (or credits) this source in.
    let exists: boolean;
    // An automatic debit is paid on its own: see below.
    let automatic = false;
    let debited = false;
    if (kind === 'expense') {
        const expense = await database.expense.findFirst({
            where: { id: sourceId, userId },
            include: { card: { select: { closingDay: true, dueDay: true } } },
        });
        if (!expense) throw new NotFoundError('Forecast source not found');
        if (expense.paymentMethod === 'CREDIT' && hasBillingCycle(expense.card)) {
            throw new ConflictError('Compras no cartão são pagas pela fatura.');
        }
        const start = chargeStart(expense);
        const offset = monthIndex(dueMonth) - monthIndex(start);
        exists = chargeAt(expense, offset) !== null;
        automatic = expense.paymentMethod === 'AUTOMATIC_DEBIT';
        debited = exists && paidOnItsOwn(expense.paymentMethod, addMonthsClamped(start, offset), currentDate());
    } else {
        const income = await database.income.findFirst({ where: { id: sourceId, userId } });
        if (!income) throw new NotFoundError('Forecast source not found');
        exists = incomeOccursIn(income, dueMonth);
    }

    if (!exists) {
        throw new NotFoundError('Forecast occurrence not found');
    }

    const amount = parsed.actualAmountInCents !== undefined ? parseCents(parsed.actualAmountInCents) : null;

    const data = {
        status: parsed.status,
        actualAmountInCents: amount,
        settledAt: parsed.status === 'SETTLED' ? new Date() : null,
    };

    if (kind === 'expense') {
        await requireRoom(database, userId, 'expenseOccurrence');
        const where = { expenseId_dueMonth: { expenseId: sourceId, dueMonth } };
        // A pending mark on an automatic debit says that it failed. Undoing an early
        // payment, or putting back a canceled month, says no such thing: with no mark,
        // the month is paid on its due date again.
        const unmark =
            automatic &&
            parsed.status === 'PENDING' &&
            (!debited || (await database.expenseOccurrence.findUnique({ where }))?.status === 'CANCELED');
        const saved = await database.expenseOccurrence.upsert({
            where,
            create: {
                ...data,
                userId,
                expenseId: sourceId,
                dueMonth,
            },
            update: data,
        });
        if (unmark) await database.expenseOccurrence.delete({ where });
        return saved;
    }

    await requireRoom(database, userId, 'incomeOccurrence');
    return database.incomeOccurrence.upsert({
        where: {
            incomeId_dueMonth: {
                incomeId: sourceId,
                dueMonth,
            },
        },
        create: {
            ...data,
            userId,
            incomeId: sourceId,
            dueMonth,
        },
        update: data,
    });
}

const bulkSchema = z.object({
    items: z
        .array(z.object({ sourceId: z.string().trim().min(1), month: z.string().regex(PERIOD) }))
        .min(1)
        .max(100),
    status: z.enum(['PENDING', 'SETTLED']),
});

/**
 * Marks several months at once (the tables' "Marcar como pagas/recebidas"), all
 * or nothing: each month is checked like a single update, in one transaction.
 */
export async function updateForecastOccurrences(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    kind: 'expense' | 'income',
    input: z.input<typeof bulkSchema>,
) {
    const { items, status } = bulkSchema.parse(input);
    const keys = new Set(items.map((item) => item.sourceId + ':' + item.month));
    if (keys.size !== items.length) throw new ValidationError('Duplicate occurrences');
    return withSerializableRetry(() =>
        database.$transaction(
            async (tx) => {
                for (const item of items) {
                    await applyOccurrenceUpdate(tx, userId, kind, item.sourceId, { month: item.month, status });
                }
                return items.length;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}
