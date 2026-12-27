import type { PrismaClient } from '@prisma/client';
import { MAX_CENTS, MIN_CENTS } from '@/lib/money';

type Candidate = {
    providerTransactionId: string;
    cardId: string;
    amountInCents: bigint;
    occurredAt: Date;
    description: string;
    /** The category printed in the file, if any. */
    category?: string;
};
type Existing = {
    providerTransactionId: string;
    cardId: string;
};
type Conflict = { candidate: Candidate; existing: Candidate };

function keyOf(value: { cardId: string; providerTransactionId: string }) {
    return JSON.stringify([value.cardId, value.providerTransactionId]);
}

/**
 * A non-mutating preview for invoice imports. Callers must scope the existing
 * records to the authenticated owner before passing them to this function.
 *
 * A purchase already imported is a duplicate, whatever the user edited since
 * (description, category, amount): importing the same invoice again never
 * overwrites their changes. Only two different rows of the same batch with one
 * identifier are a conflict.
 */
export function reconcileImportedTransactions(candidates: Candidate[], existing: Existing[]) {
    const known = new Set<string>();
    for (const item of existing) {
        if (!item.cardId.trim() || !item.providerTransactionId.trim()) {
            throw new Error('Invalid existing transaction identity');
        }
        known.add(keyOf(item));
    }
    const batch = new Map<string, Candidate>();

    const toImport: Candidate[] = [];
    const duplicates: Candidate[] = [];
    const conflicts: Conflict[] = [];

    for (const candidate of candidates) {
        if (
            !candidate.cardId.trim() ||
            !candidate.providerTransactionId.trim() ||
            !candidate.description.trim() ||
            candidate.amountInCents === BigInt(0) ||
            candidate.amountInCents > MAX_CENTS ||
            candidate.amountInCents < MIN_CENTS ||
            Number.isNaN(candidate.occurredAt.getTime())
        ) {
            throw new Error('Invalid imported transaction');
        }

        const key = keyOf(candidate);
        const previous = batch.get(key);
        if (known.has(key)) {
            duplicates.push(candidate);
        } else if (!previous) {
            toImport.push(candidate);
            batch.set(key, candidate);
        } else if (
            previous.amountInCents !== candidate.amountInCents ||
            previous.description !== candidate.description ||
            previous.occurredAt.getTime() !== candidate.occurredAt.getTime()
        ) {
            conflicts.push({ candidate, existing: previous });
        } else {
            duplicates.push(candidate);
        }
    }

    return { toImport, duplicates, conflicts };
}

/** The card's purchases already imported with any of the candidates' identifiers (archived ones too). */
export async function findImported(
    database: Pick<PrismaClient, 'expense'>,
    userId: string,
    cardId: string,
    candidates: readonly { providerTransactionId: string }[],
) {
    const rows = await database.expense.findMany({
        where: {
            userId,
            cardId,
            source: 'IMPORTED',
            externalId: { in: [...new Set(candidates.map((item) => item.providerTransactionId))] },
        },
        select: { externalId: true, cardId: true },
    });
    return rows.map((row) => ({ providerTransactionId: row.externalId ?? '', cardId: row.cardId ?? cardId }));
}
