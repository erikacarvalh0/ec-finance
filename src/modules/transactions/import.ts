import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { findImported, reconcileImportedTransactions } from './reconciliation';
import { createMissingCategories, loadCategorizer } from './categorize';
import { findRecurring, isKnownFixed } from '@/modules/expenses/fixed';
import { invoicePeriodFor } from '@/modules/cards/cycles';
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

/**
 * Saves the purchases of a card's invoice. With `period` (the invoice being
 * imported), they take the place of the expense that stood for that whole
 * invoice, if any (see cards/payment-notices.ts); its payments stay.
 */
export async function importCardTransactions(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    cardId: string,
    input: unknown,
    period?: string,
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
            select: {
                id: true,
                closingDay: true,
                dueDay: true,
                cycleHistory: { select: { untilPeriod: true, closingDay: true, dueDay: true } },
            },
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
            select: {
                id: true,
                description: true,
                amountInCents: true,
                type: true,
                date: true,
                createdAt: true,
                categoryId: true,
                fixedByUser: true,
            },
        });
        const categorize = await loadCategorizer(transaction, userId);
        const suggestions = preview.toImport.map(categorize);
        const createdCategories = await createMissingCategories(transaction, userId, suggestions);
        const purchases = preview.toImport.map((item, index) => ({
            ...item,
            date: item.occurredAt,
            categoryId: suggestions[index]?.id ?? createdCategories.get(suggestions[index]?.name ?? '') ?? null,
        }));
        // And one that repeats every month (a subscription) is marked by itself.
        const recurring = findRecurring(
            purchases,
            history.map((item) => ({ ...item, date: item.date ?? item.createdAt })),
        );
        const fixed = purchases.map((item, index) => recurring.indexes.has(index) || isKnownFixed(item, history));
        const fixedCount = fixed.filter(Boolean).length;
        // Imported purchases are expenses like any other, paid with the card's invoice.
        const created = await transaction.expense.createMany({
            data: purchases.map((item, index) => ({
                userId,
                cardId,
                source: 'IMPORTED' as const,
                externalId: item.providerTransactionId,
                description: item.description,
                amountInCents: item.amountInCents,
                paymentMethod: 'CREDIT' as const,
                type: fixed[index] ? ('FIXED' as const) : ('VARIABLE' as const),
                installments: 1,
                categoryId: item.categoryId,
                date: item.occurredAt,
                createdAt: item.occurredAt,
            })),
            skipDuplicates: true,
        });
        if (recurring.laterIds.length > 0)
            await transaction.expense.updateMany({
                where: { id: { in: recurring.laterIds }, userId, cardId, fixedByUser: false },
                data: { type: 'FIXED' },
            });
        const { closingDay, dueDay, cycleHistory } = card;
        let replacedTotal = false;
        // Only when purchases really land on it: a file imported to the wrong month must not erase the total.
        if (
            period &&
            closingDay &&
            dueDay &&
            preview.toImport.some(
                (item) => invoicePeriodFor({ closingDay, dueDay, cycleHistory }, item.occurredAt) === period,
            )
        ) {
            const { count } = await transaction.expense.deleteMany({
                where: { userId, cardId, invoiceTotalFor: period },
            });
            replacedTotal = count > 0;
        }
        return {
            ...(replacedTotal ? { replacedTotal } : {}),
            ...(fixedCount > 0 ? { fixedCount } : {}),
            importedCount: created.count,
            duplicateCount: preview.duplicates.length + preview.toImport.length - created.count,
        };
    });
}
