import { purchaseName } from '@/modules/expenses/fixed';
import { periodKey } from '@/lib/period';

/**
 * Expected repetitions of the imported purchases marked as fixed, for Planejamento only.
 *
 * An imported purchase is one real charge, and the next one comes with the next
 * invoice (see charges.ts). Until that invoice is imported, the forecast expects
 * the purchase again, with the amount of the last earlier invoice that has it:
 *
 * - From the current month on, never in the past.
 * - Up to the current month's invoice: only while nothing was imported into it.
 *   In a later invoice: unless the purchase itself is already there.
 * - Not once the newest one is unmarked, nor once it is gone: the card's last invoice imported before the current
 *   month no longer has a purchase with the same description.
 */
export interface ImportedPurchase {
    id: string;
    cardId: string;
    description: string;
    amountInCents: bigint;
    installments: number;
    type: 'FIXED' | 'VARIABLE';
    /** YYYY-MM invoice it was imported into (or its own month, on a card without billing days). */
    period: string;
}

const nameOf = (purchase: ImportedPurchase) => purchase.cardId + ':' + purchaseName(purchase.description);

/** Tells whether a purchase is expected again in the invoice of `period`. */
export function expectImportedFixed(purchases: readonly ImportedPurchase[], currentMonth: Date) {
    const current = periodKey(currentMonth);
    const importedInto = new Set<string>();
    const namedIn = new Map<string, Set<string>>();
    const lastClosed = new Map<string, string>();
    for (const purchase of purchases) {
        const { cardId, period } = purchase;
        const name = nameOf(purchase);
        importedInto.add(cardId + ':' + period);
        namedIn.set(name, (namedIn.get(name) ?? new Set()).add(period));
        if (period < current && period > (lastClosed.get(cardId) ?? '')) lastClosed.set(cardId, period);
    }

    const expected = new Map<string, ImportedPurchase>();
    for (const purchase of purchases) {
        const name = nameOf(purchase);
        if (purchase.type !== 'FIXED' || purchase.installments > 1 || purchase.amountInCents <= BigInt(0)) continue;
        const closed = lastClosed.get(purchase.cardId);
        if (closed && closed > purchase.period && !namedIn.get(name)?.has(closed)) continue;
        expected.set(purchase.id, purchase);
    }

    return (id: string, period: string) => {
        const purchase = expected.get(id);
        if (!purchase || period <= purchase.period) return false;
        // In several invoices: the newest one before this invoice decides (it may be unmarked).
        const named = namedIn.get(nameOf(purchase));
        for (const other of named ?? []) if (other > purchase.period && other < period) return false;
        return period <= current ? !importedInto.has(purchase.cardId + ':' + period) : !named?.has(period);
    };
}
