import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';

/**
 * Marks an imported card purchase as a fixed expense, or back as variable. It
 * stays one charge either way: an imported purchase never repeats on its own
 * (the next one comes in the next invoice). A manual expense changes type by
 * editing it, which also repeats it.
 */
export async function setImportedExpenseFixed(
    database: Pick<PrismaClient, 'expense'>,
    userId: string,
    expenseId: string,
    fixed: boolean,
) {
    if (!userId.trim() || !expenseId.trim()) throw new Error('Authenticated user and expense are required');
    const { count } = await database.expense.updateMany({
        where: { id: expenseId, userId, source: 'IMPORTED' },
        data: { type: fixed ? 'FIXED' : 'VARIABLE' },
    });
    if (count === 0) throw new NotFoundError('Imported expense not found');
}
