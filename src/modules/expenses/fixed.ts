import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';
import { cleanStoreName } from '@/modules/transactions/store-name';

/** How purchases of different invoices are recognized as the same one: by description, without the payment processor (older imports kept it). */
export const purchaseName = (description: string) =>
    cleanStoreName(description.trim()).replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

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

type CardPurchase = Purchase & { date: Date; categoryId: string | null };
type SavedPurchase = CardPurchase & { id: string; type: 'FIXED' | 'VARIABLE'; fixedByUser: boolean };

const DAY = 24 * 60 * 60 * 1000;
/** About a month apart: the bank may post the same subscription a few days earlier or later. */
const aMonthApart = (earlier: Date, later: Date) => {
    const days = Math.round((later.getTime() - earlier.getTime()) / DAY);
    return days >= 25 && days <= 36;
};
/** How many monthly charges make a purchase a fixed expense. */
const MIN_CHARGES = 3;

/**
 * Finds purchases being imported that repeat every month, like a subscription:
 * at least three charges in a row, about a month apart, with the same
 * description, amount and category (one without a category matches any).
 * A store bought from several times a month does not repeat monthly.
 *
 * Installments and refunds never count. When the user took the mark off one of
 * them, the card's later purchases are left alone.
 *
 * Returns the indexes of `purchases`, and the ids of saved charges that come
 * after them (an older invoice imported last) and were not decided by the user.
 */
export function findRecurring(purchases: readonly CardPurchase[], history: readonly SavedPurchase[]) {
    const indexes = new Set<number>();
    const laterIds = new Set<string>();
    const counts = ({ description, amountInCents }: Purchase) =>
        amountInCents > BigInt(0) && !/parcela\s+\d+/i.test(description);

    purchases.forEach((purchase, index) => {
        if (!counts(purchase)) return;
        const name = purchaseName(purchase.description);
        const named = history.filter((item) => counts(item) && purchaseName(item.description) === name);

        const decided = named.filter((item) => item.fixedByUser);
        const decidedAmount = decided.filter((item) => item.amountInCents === purchase.amountInCents);
        const [choice] = (decidedAmount.length ? decidedAmount : decided).sort(
            (a, b) => b.date.getTime() - a.date.getTime(),
        );
        if (choice?.type === 'VARIABLE') return;

        const same = (item: CardPurchase) =>
            item.amountInCents === purchase.amountInCents &&
            (!item.categoryId || !purchase.categoryId || item.categoryId === purchase.categoryId);
        const charges: { date: Date; saved?: SavedPurchase; current?: boolean }[] = [
            ...named.filter(same).map((item) => ({ date: item.date, saved: item })),
            ...purchases
                .filter((item) => counts(item) && purchaseName(item.description) === name && same(item))
                .map((item) => ({ date: item.date, current: item === purchase })),
        ].sort((a, b) => a.date.getTime() - b.date.getTime());

        const at = charges.findIndex((charge) => charge.current);
        let first = at;
        let last = at;
        while (first > 0 && aMonthApart(charges[first - 1].date, charges[first].date)) first--;
        while (last < charges.length - 1 && aMonthApart(charges[last].date, charges[last + 1].date)) last++;
        if (last - first + 1 < MIN_CHARGES) return;
        indexes.add(index);
        for (const { saved } of charges.slice(at + 1, last + 1))
            if (saved && saved.type === 'VARIABLE' && !saved.fixedByUser) laterIds.add(saved.id);
    });
    return { indexes, laterIds: [...laterIds] };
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
        data: { type: fixed ? 'FIXED' : 'VARIABLE', fixedByUser: true },
    });
    if (count === 0) throw new NotFoundError('Imported expense not found');
}
