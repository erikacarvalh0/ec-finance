import type { PrismaClient } from '@prisma/client';

type TransactionDatabase = Pick<PrismaClient, 'transaction'>;

function requireOwnerId(userId: string) {
    if (!userId.trim()) {
        throw new Error('Authenticated user ID is required');
    }
}

/** Latest card transactions of one month (UTC), newest first. */
export async function listMonthCardTransactions(
    database: TransactionDatabase,
    userId: string,
    year: number,
    month: number,
    take = 25,
) {
    requireOwnerId(userId);

    return database.transaction.findMany({
        where: {
            userId,
            occurredAt: {
                gte: new Date(Date.UTC(year, month - 1, 1)),
                lt: new Date(Date.UTC(year, month, 1)),
            },
        },
        orderBy: { occurredAt: 'desc' },
        take,
        select: {
            id: true,
            description: true,
            amountInCents: true,
            isFixed: true,
            occurredAt: true,
        },
    });
}

/** Most recent card transactions, used to link manual expenses to imported ones. */
export async function listRecentCardTransactions(
    database: TransactionDatabase,
    userId: string,
    take = 100,
) {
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
