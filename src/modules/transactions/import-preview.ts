import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { loadCategorizer } from './categorize';
import { findImported, reconcileImportedTransactions } from './reconciliation';
import { NotFoundError, ValidationError } from '@/lib/errors';

type Database = Pick<PrismaClient, 'creditCard' | 'expense' | 'category'>;
const transactionSchema = z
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
const batchSchema = z.array(transactionSchema).max(500);

export async function previewCardTransactionImport(database: Database, userId: string, cardId: string, input: unknown) {
    if (!userId.trim() || !cardId.trim()) {
        throw new Error('Authenticated user and card are required');
    }
    const parsed = batchSchema.parse(input);
    const candidates = parsed.map((item) => {
        const amountInCents = BigInt(item.amountInCents);
        if (amountInCents > BigInt('9223372036854775807') || amountInCents < BigInt('-9223372036854775808')) {
            throw new ValidationError('Transaction amount exceeds the supported range');
        }
        return {
            providerTransactionId: item.providerTransactionId,
            cardId,
            description: item.description,
            amountInCents,
            occurredAt: new Date(item.occurredAt),
            category: item.category,
        };
    });

    const card = await database.creditCard.findFirst({
        where: { id: cardId, userId },
        select: { id: true },
    });
    if (!card) throw new NotFoundError('Credit card not found');

    if (candidates.length === 0) {
        return { toImport: [], duplicates: [], conflicts: [] };
    }

    const existing = await findImported(database, userId, cardId, candidates);
    const result = reconcileImportedTransactions(candidates, existing);
    if (result.toImport.length === 0) return { ...result, toImport: [] };
    const categorize = await loadCategorizer(database, userId);
    return { ...result, toImport: result.toImport.map((item) => ({ ...item, suggestedCategory: categorize(item) })) };
}
