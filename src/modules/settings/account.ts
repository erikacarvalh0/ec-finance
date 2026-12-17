import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';

/** The word the user types to confirm the account deletion. */
export const DELETE_ACCOUNT_CONFIRMATION = 'EXCLUIR';

/**
 * Deletes the user and, through the database cascades, everything they own:
 * sessions and sign-in accounts, expenses, incomes, cards and invoices,
 * categories, investments, budgets, goals and preferences. It cannot be undone.
 */
export async function deleteAccount(db: Pick<PrismaClient, 'user'>, userId: string) {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    const { count } = await db.user.deleteMany({ where: { id: userId } });
    if (count === 0) throw new NotFoundError('Account not found');
}

/** Ends every session of the user, on all devices, including the one asking. */
export async function endAllSessions(db: Pick<PrismaClient, 'session'>, userId: string) {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    await db.session.deleteMany({ where: { userId } });
}
