import { Prisma, type PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { withSerializableRetry } from '@/lib/serializable';
import { monthIndex, periodStart } from '@/lib/period';
import { chargesOnce } from '@/modules/ledger/charges';
import { firstChargeMonth, splitExpense, type fromMonthSchema } from './split';

/**
 * Archives or restores an owned expense without deleting historical records.
 *
 * With `from`, an expense that charges in several months is archived from that
 * month on: the months before stay in the list and in every total. In its
 * first month, or without `from`, the whole expense is archived.
 */
export async function setExpenseArchived(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    recordId: string,
    archived: boolean,
    from?: z.output<typeof fromMonthSchema>,
): Promise<boolean> {
    if (!userId.trim() || !recordId.trim()) {
        throw new Error('Authenticated user and record ID are required');
    }

    return withSerializableRetry(() =>
        database.$transaction(
            async (tx) => {
                const expense = await tx.expense.findFirst({
                    where: { id: recordId, userId, archivedAt: archived ? null : { not: null } },
                });
                if (!expense) return false;

                const archivedAt = archived ? new Date() : null;
                const month = archived && from ? periodStart(from.chargeMonth) : null;
                if (month && !chargesOnce(expense) && monthIndex(month) > firstChargeMonth(expense)) {
                    await splitExpense(tx, expense, month, { ...expense, id: undefined, startsOn: month, archivedAt });
                } else {
                    await tx.expense.update({ where: { id: recordId, userId }, data: { archivedAt } });
                }
                return true;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}
