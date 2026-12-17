import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { findImported, reconcileImportedTransactions } from './reconciliation';
import { createMissingCategories, loadCategorizer } from './categorize';
import { isKnownFixed } from '@/modules/expenses/fixed';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { requireRoom } from '@/lib/account-limits';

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

export async function importCardTransactions(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    cardId: string,
    input: unknown,
) {
    if (!userId.trim() || !cardId.trim()) {
        throw new Error('Authenticated user and card are required');
    }
    const parsed = z.array(itemSchema).max(500).parse(input);
    const candidates = parsed.map((item) => {
        const amountInCents = BigInt(item.amountInCents);
        if (amountInCents > BigInt('9223372036854775807') || amountInCents < BigInt('-9223372036854775808')) {
            throw new ValidationError('Transaction amount exceeds the supported range');
        }
        return {
            cardId,
            providerTransactionId: item.providerTransactionId,
            description: item.description,
            amountInCents,
            occurredAt: new Date(item.occurredAt),
            category: item.category,
        };
    });

    return database.$transaction(async (transaction) => {
        const card = await transaction.creditCard.findFirst({
            where: { id: cardId, userId },
            select: { id: true },
        });
        if (!card) throw new NotFoundError('Credit card not found');
        if (candidates.length === 0) {
            return { importedCount: 0, duplicateCount: 0 };
        }

        const existing = await findImported(transaction, userId, cardId, candidates);
        const preview = reconcileImportedTransactions(candidates, existing);
        if (preview.conflicts.length > 0) {
            throw new ConflictError('Conflicting imported transactions');
        }
        if (preview.toImport.length === 0) {
            return { importedCount: 0, duplicateCount: preview.duplicates.length };
        }
        await requireRoom(transaction, userId, 'expense', preview.toImport.length);
        // A purchase the user marked as fixed in another invoice comes already marked.
        const history = await transaction.expense.findMany({
            where: { userId, cardId, source: 'IMPORTED', archivedAt: null },
            select: { description: true, amountInCents: true, type: true, date: true, createdAt: true },
        });
        const categorize = await loadCategorizer(transaction, userId);
        const suggestions = preview.toImport.map(categorize);
        const createdCategories = await createMissingCategories(transaction, userId, suggestions);
        // Imported purchases are expenses like any other, paid with the card's invoice.
        const created = await transaction.expense.createMany({
            data: preview.toImport.map((item, index) => ({
                userId,
                cardId,
                source: 'IMPORTED' as const,
                externalId: item.providerTransactionId,
                description: item.description,
                amountInCents: item.amountInCents,
                paymentMethod: 'CREDIT' as const,
                type: isKnownFixed(item, history) ? ('FIXED' as const) : ('VARIABLE' as const),
                installments: 1,
                categoryId: suggestions[index]?.id ?? createdCategories.get(suggestions[index]?.name ?? '') ?? null,
                date: item.occurredAt,
                createdAt: item.occurredAt,
            })),
            skipDuplicates: true,
        });
        return {
            importedCount: created.count,
            duplicateCount: preview.duplicates.length + preview.toImport.length - created.count,
        };
    });
}
