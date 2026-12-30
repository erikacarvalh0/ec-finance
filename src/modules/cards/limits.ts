import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { NotFoundError } from '@/lib/errors';
import { parseCents } from '@/lib/money';
import { requireOwnedCard } from './ownership';

type Database = Pick<PrismaClient, 'creditCard' | 'expense' | 'invoicePayment'>;

const limitSchema = z.object({
    creditLimitInCents: z
        .string()
        .regex(/^[1-9][0-9]*$/)
        .max(18),
});

export function calculateCardLimit(
    creditLimitInCents: bigint,
    alreadyUsedInCents: bigint,
    expenses: Array<{ amountInCents: bigint }> = [],
) {
    if (creditLimitInCents <= BigInt(0)) throw new Error('Invalid card limit');
    const purchases = expenses.reduce((sum, expense) => sum + expense.amountInCents, BigInt(0));
    const estimatedUsedInCents = alreadyUsedInCents + purchases;
    const estimatedAvailableInCents = creditLimitInCents - estimatedUsedInCents;
    const utilizationPercentage = Number((estimatedUsedInCents * BigInt(100)) / creditLimitInCents);
    return {
        creditLimitInCents,
        estimatedUsedInCents,
        estimatedAvailableInCents,
        utilizationPercentage,
    };
}

export async function configureCardLimit(
    database: Database,
    userId: string,
    cardId: string,
    input: { creditLimitInCents: string },
) {
    if (!userId.trim() || !cardId.trim()) throw new Error('Authenticated owner and card ID required');
    const parsed = limitSchema.parse(input);
    const creditLimitInCents = parseCents(parsed.creditLimitInCents);
    await requireOwnedCard(database, userId, cardId);
    return database.creditCard.update({
        where: { id: cardId, userId },
        data: { creditLimitInCents },
    });
}

export async function getCardLimitOverview(database: Database, userId: string, cardId: string) {
    if (!userId.trim() || !cardId.trim()) throw new Error('Authenticated owner and card ID required');
    const card = await database.creditCard.findFirst({
        where: { id: cardId, userId },
        select: { id: true, creditLimitInCents: true },
    });
    if (!card) throw new NotFoundError('Card not found');
    if (card.creditLimitInCents === null) return null;

    const [expenses, payments] = await Promise.all([
        database.expense.findMany({
            // Archived records are out of every total. The rest of an expense changed from a
            // month on (`startsOn`) is the same purchase, already counted once.
            where: { userId, cardId, paymentMethod: 'CREDIT', archivedAt: null, startsOn: null },
            select: { amountInCents: true },
        }),
        database.invoicePayment.findMany({
            where: { userId, cardId },
            select: { amountInCents: true },
        }),
    ]);
    const recordedPaid = payments.reduce((sum, item) => sum + item.amountInCents, BigInt(0));
    const estimate = calculateCardLimit(card.creditLimitInCents, -recordedPaid, expenses);
    return {
        ...estimate,
        // This uses recorded purchases since account creation; bank-authorized
        // holds, fees, refunds and pre-existing card balances are not known.
        calculation: 'RECORDED_ESTIMATE' as const,
    };
}
