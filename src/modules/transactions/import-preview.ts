import type { PrismaClient } from '@prisma/client';
import { loadCategorizer } from './categorize';
import { findImported, reconcileImportedTransactions } from './reconciliation';
import { NotFoundError } from '@/lib/errors';
import { parseImportCandidates } from './import-input';

type Database = Pick<PrismaClient, 'creditCard' | 'expense' | 'category'>;

export async function previewCardTransactionImport(database: Database, userId: string, cardId: string, input: unknown) {
    if (!userId.trim() || !cardId.trim()) {
        throw new Error('Authenticated user and card are required');
    }
    const candidates = parseImportCandidates(cardId, input);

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
    const categorize = await loadCategorizer(database, userId, cardId);
    return { ...result, toImport: result.toImport.map((item) => ({ ...item, suggestedCategory: categorize(item) })) };
}
