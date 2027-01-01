import type { Prisma, PrismaClient } from '@prisma/client';
import { monthIndex } from '@/lib/period';
import { importedInstallment } from '@/modules/transactions/invoice-fields';
import { purchaseName } from './fixed';

/**
 * Imported charges of the same purchase. Each installment, and each month of a
 * subscription, is imported as an expense of its own, with nothing linking them:
 * they are recognized by card, store, amount and installment number.
 */
export type ImportedCharge = {
    cardId: string | null;
    description: string;
    amountInCents: bigint;
    type: 'FIXED' | 'VARIABLE';
    date: Date;
};

/** How far the amounts of installments can be, in cents, when how many there are is not printed. */
const ROUNDING = 12;

function installmentOf({ description }: ImportedCharge) {
    const printed = importedInstallment(description);
    if (!printed) return null;
    const [number, total = null] = printed.split('/').map(Number);
    return { number, total, store: purchaseName(description.trim().replace(/ - parcela [\d/]+$/i, '')) };
}

const monthsBetween = (from: ImportedCharge, to: ImportedCharge) => monthIndex(to.date) - monthIndex(from.date);

/** The other installments of `charge` among `others`. */
export function sameInstallments<T extends ImportedCharge>(charge: ImportedCharge, others: readonly T[]) {
    const own = installmentOf(charge);
    if (!own) return [];
    const found = others.flatMap((item) => {
        const other = installmentOf(item);
        if (!other || item.cardId !== charge.cardId || other.store !== own.store || other.total !== own.total)
            return [];
        // Dividing the purchase leaves some cents to one of the installments.
        const apart = item.amountInCents - charge.amountInCents;
        const limit = BigInt(own.total ?? ROUNDING);
        if (other.number === own.number || apart > limit || apart < -limit) return [];
        // The date can be a month off its invoice, near the closing day.
        const off = Math.abs(monthsBetween(charge, item) - (other.number - own.number));
        return off <= 1 ? [{ item, number: other.number, off }] : [];
    });
    // The same purchase made in two months in a row: the one that follows the months.
    return found
        .filter(({ number, off }) => found.every((other) => other.number !== number || other.off >= off))
        .map(({ item, number }) => ({ item, number, later: number > own.number }));
}

/** The charges of the same purchase after `charge`: its next installments, or a subscription's next months. */
export function laterCharges<T extends ImportedCharge>(charge: ImportedCharge, others: readonly T[]): T[] {
    if (installmentOf(charge)) {
        return sameInstallments(charge, others)
            .filter(({ later }) => later)
            .map(({ item }) => item);
    }
    if (charge.type !== 'FIXED') return [];
    const name = purchaseName(charge.description);
    const named = others.filter(
        (item) => item.cardId === charge.cardId && item.type === 'FIXED' && purchaseName(item.description) === name,
    );
    // Two subscriptions of the same store are told apart by the amount; a single one may change its price.
    const single = (month: ImportedCharge) => named.filter((item) => monthsBetween(month, item) === 0).length <= 1;
    return named.filter(
        (item) =>
            monthsBetween(charge, item) > 0 &&
            (item.amountInCents === charge.amountInCents || (single(charge) && single(item))),
    );
}

/** The category of the closest installment before `charge` that has one. */
export function previousCategory(
    charge: ImportedCharge,
    others: readonly (ImportedCharge & { categoryId: string | null })[],
) {
    const [previous] = sameInstallments(charge, others)
        .filter(({ item, later }) => !later && item.categoryId)
        .sort((a, b) => b.number - a.number);
    return previous?.item.categoryId ?? null;
}

type SavedCharge = Prisma.ExpenseGetPayload<{
    select: {
        id: true;
        source: true;
        cardId: true;
        description: true;
        amountInCents: true;
        type: true;
        date: true;
        createdAt: true;
    };
}>;
const dated = <T extends { date: Date | null; createdAt: Date }>(item: T) => ({
    ...item,
    date: item.date ?? item.createdAt,
});

/** The ids of the charges after these ones, already imported, that are of the same purchases. */
export async function findLaterCharges(
    database: Pick<PrismaClient, 'expense'>,
    userId: string,
    charges: readonly SavedCharge[],
) {
    const imported = charges.filter(({ source, cardId }) => source === 'IMPORTED' && cardId).map(dated);
    if (imported.length === 0) return [];
    const others = await database.expense.findMany({
        where: { userId, source: 'IMPORTED', cardId: { in: [...new Set(imported.map(({ cardId }) => cardId!))] } },
        select: {
            id: true,
            cardId: true,
            description: true,
            amountInCents: true,
            type: true,
            date: true,
            createdAt: true,
        },
    });
    const candidates = others.map(dated);
    return [...new Set(imported.flatMap((charge) => laterCharges(charge, candidates).map(({ id }) => id)))];
}
