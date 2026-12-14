import type { PrismaClient } from '@prisma/client';

type TransactionDatabase = Pick<PrismaClient, 'transaction'>;

function requireOwnerId(userId: string) {
    if (!userId.trim()) {
        throw new Error('Authenticated user ID is required');
    }
}

/** Most recent card transactions, used to link manual expenses to imported ones. */
export async function listRecentCardTransactions(database: TransactionDatabase, userId: string, take = 100) {
    requireOwnerId(userId);

    return database.transaction.findMany({
        where: { userId },
        select: {
            id: true,
            cardId: true,
            description: true,
            amountInCents: true,
        },
        orderBy: { occurredAt: 'desc' },
        take,
    });
}
