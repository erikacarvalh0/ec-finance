import { z } from 'zod';
import { parseCents } from '@/lib/money';

const itemSchema = z
    .object({
        providerTransactionId: z.string().trim().min(1).max(255),
        description: z.string().trim().min(1).max(255),
        // Negative amounts are credits and refunds (see cards/adjustments.ts).
        amountInCents: z
            .string()
            .regex(/^-?[1-9][0-9]*$/)
            .max(20),
        occurredAt: z.iso.datetime({ offset: true }),
        /** The category printed in the file, if any (see categorize.ts). */
        category: z.string().trim().max(100).optional(),
    })
    .strict();

/** The purchases sent to be previewed or imported into a card: both accept exactly the same ones. */
export function parseImportCandidates(cardId: string, input: unknown) {
    return z
        .array(itemSchema)
        .max(500)
        .parse(input)
        .map((item) => ({
            cardId,
            providerTransactionId: item.providerTransactionId,
            description: item.description,
            amountInCents: parseCents(item.amountInCents, 'Transaction amount exceeds the supported range'),
            occurredAt: new Date(item.occurredAt),
            category: item.category,
        }));
}
