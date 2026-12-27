import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { repeatsMonthly } from '@/modules/income/recurrence';
import { withSerializableRetry } from '@/lib/serializable';
import { utcDate } from '@/lib/period';

type Database = Pick<PrismaClient, 'expense' | 'income'>;
type RecurrenceKind = 'expense' | 'income';

const dateSchema = z.iso.date();

// Serializable: the "is a recurring record" checks must still hold when endsOn
// is written, even if the record is edited concurrently (updateOwnedExpense).
export async function endOwnedRecurrence(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    kind: RecurrenceKind,
    sourceId: string,
    endDate: string,
) {
    return withSerializableRetry(() =>
        database.$transaction((tx) => applyRecurrenceEnd(tx, userId, kind, sourceId, endDate), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        }),
    );
}

async function applyRecurrenceEnd(
    database: Database,
    userId: string,
    kind: RecurrenceKind,
    sourceId: string,
    endDate: string,
) {
    if (!userId.trim() || !sourceId.trim()) {
        throw new Error('Authenticated owner and record ID are required');
    }

    const validatedDate = dateSchema.parse(endDate);
    const endsOn = utcDate(validatedDate);

    if (kind === 'expense') {
        const expense = await database.expense.findFirst({
            where: { id: sourceId, userId },
            select: {
                id: true,
                type: true,
                installments: true,
                date: true,
                createdAt: true,
            },
        });

        if (!expense) {
            throw new NotFoundError('Record not found');
        }

        if (expense.type !== 'FIXED' || expense.installments !== 1) {
            throw new ValidationError('Not a recurring record');
        }

        const startsOn = expense.date ?? expense.createdAt;

        if (endsOn.getTime() < Date.UTC(startsOn.getUTCFullYear(), startsOn.getUTCMonth(), startsOn.getUTCDate())) {
            throw new ValidationError('End date precedes start date');
        }

        return database.expense.update({
            where: { id: sourceId, userId },
            data: { endsOn },
        });
    }

    const income = await database.income.findFirst({
        where: { id: sourceId, userId },
        select: { id: true, type: true, date: true },
    });

    if (!income) {
        throw new NotFoundError('Record not found');
    }

    if (!repeatsMonthly(income.type)) {
        throw new ValidationError('Not a recurring record');
    }

    if (income.date && endsOn < income.date) {
        throw new ValidationError('End date precedes start date');
    }

    return database.income.update({
        where: { id: sourceId, userId },
        data: { endsOn },
    });
}
