import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';

/** Refuses a card that is missing or of another user. */
export async function requireOwnedCard(database: Pick<PrismaClient, 'creditCard'>, userId: string, cardId: string) {
    const card = await database.creditCard.findFirst({ where: { id: cardId, userId }, select: { id: true } });
    if (!card) throw new NotFoundError('Card not found');
}
