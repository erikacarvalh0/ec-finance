import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';

/** How purchases of different invoices are recognized as the same one: by description. */
export const purchaseName = (description: string) => description.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

type Purchase = { description: string; amountInCents: bigint };

/**
 * Whether a purchase being imported is one the user marked as fixed: the card's
 * most recent purchase with the same description decides, so unmarking it stops
 * the next ones. Several can share a description (two subscriptions billed by
 * the same store): those with the same amount come first. Refunds never are.
 */
export function isKnownFixed(
    purchase: Purchase,
    history: readonly (Purchase & { type: 'FIXED' | 'VARIABLE'; date: Date | null; createdAt: Date })[],
) {
    if (purchase.amountInCents <= BigInt(0)) return false;
    const name = purchaseName(purchase.description);
    const same = history.filter((item) => item.amountInCents > BigInt(0) && purchaseName(item.description) === name);
    const sameAmount = same.filter((item) => item.amountInCents === purchase.amountInCents);
    const time = (item: (typeof same)[number]) => (item.date ?? item.createdAt).getTime();
    const [latest] = (sameAmount.length ? sameAmount : same).sort((a, b) => time(b) - time(a));
    return latest?.type === 'FIXED';
}

/**
 * Marks an imported card purchase as a fixed expense, or back as variable. It
 * stays one charge either way (the next one comes in the next invoice, already
 * marked: see isKnownFixed). A manual expense changes type by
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
