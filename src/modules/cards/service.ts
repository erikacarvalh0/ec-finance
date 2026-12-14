import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { buildCardInvoice } from './invoice';
import { previousPeriod } from './cycles';
import { withSerializableRetry } from '@/lib/serializable';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';

type CardDatabase = Pick<PrismaClient, 'creditCard' | 'transaction' | 'expense' | 'bankConnection'>;

const billingCycleSchema = z.object({
    closingDay: z.number().int().min(1).max(31),
    dueDay: z.number().int().min(1).max(31),
});

function requireOwner(userId: string, cardId: string): void {
    if (!userId.trim() || !cardId.trim()) {
        throw new Error('Authenticated user and card ID are required');
    }
}

const limitSchema = z
    .string()
    .regex(/^[1-9]\d{0,17}$/)
    .nullable()
    .optional();
const manualCardSchema = billingCycleSchema.extend({
    name: z.string().trim().min(1).max(100),
    creditLimitInCents: limitSchema,
});

export async function createManualCard(
    database: CardDatabase,
    userId: string,
    input: z.input<typeof manualCardSchema>,
) {
    requireOwner(userId, 'new-card');
    const data = manualCardSchema.parse(input);

    const connection = await database.bankConnection.upsert({
        where: {
            userId_provider_externalItemId: {
                userId,
                provider: 'MANUAL',
                externalItemId: `manual:${userId}`,
            },
        },
        create: {
            userId,
            provider: 'MANUAL',
            externalItemId: `manual:${userId}`,
        },
        update: {},
        select: { id: true },
    });

    return database.creditCard.create({
        data: {
            userId,
            connectionId: connection.id,
            externalAccountId: `manual:${randomUUID()}`,
            name: data.name,
            closingDay: data.closingDay,
            dueDay: data.dueDay,
            creditLimitInCents: data.creditLimitInCents ? BigInt(data.creditLimitInCents) : null,
        },
    });
}

export async function listUserCards(database: CardDatabase, userId: string) {
    requireOwner(userId, 'cards');

    return database.creditCard.findMany({
        where: { userId, archivedAt: null },
        select: {
            id: true,
            name: true,
            closingDay: true,
            dueDay: true,
        },
        orderBy: { name: 'asc' },
    });
}

const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/**
 * Updates a card's name, limit and billing cycle. Once the card has purchases,
 * a new closing or due day applies from an invoice on (`effectiveFrom`,
 * YYYY-MM): the invoices before it keep the old days (kept in the card's cycle
 * history, see cycles.ts), so no recorded invoice moves.
 */
export async function configureCardCycle(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    cardId: string,
    input: z.input<typeof billingCycleSchema> & { effectiveFrom?: string | null },
) {
    requireOwner(userId, cardId);
    const parsed = billingCycleSchema
        .extend({
            name: z.string().trim().min(1).max(100).optional(),
            creditLimitInCents: limitSchema,
            effectiveFrom: periodSchema.nullable().optional(),
        })
        .parse(input);
    const { creditLimitInCents, effectiveFrom, ...fields } = parsed;
    const data = {
        ...fields,
        ...(creditLimitInCents === undefined
            ? {}
            : { creditLimitInCents: creditLimitInCents === null ? null : BigInt(creditLimitInCents) }),
    };

    return withSerializableRetry(() =>
        database.$transaction(
            async (tx) => {
                const card = await tx.creditCard.findFirst({
                    where: { id: cardId, userId },
                    select: {
                        id: true,
                        closingDay: true,
                        dueDay: true,
                        cycleHistory: { select: { untilPeriod: true }, orderBy: { untilPeriod: 'desc' }, take: 1 },
                    },
                });

                if (!card) {
                    throw new NotFoundError('Card not found');
                }

                const changed = card.closingDay !== data.closingDay || card.dueDay !== data.dueDay;
                if (changed && card.closingDay && card.dueDay) {
                    const [transactions, expenses] = await Promise.all([
                        tx.transaction.count({ where: { userId, cardId } }),
                        tx.expense.count({ where: { userId, cardId, paymentMethod: 'CREDIT' } }),
                    ]);
                    if (transactions || expenses) {
                        if (!effectiveFrom)
                            throw new ConflictError(
                                'Informe a partir de qual fatura o novo fechamento vale: as faturas anteriores continuam com as datas de antes.',
                            );
                        const lastChange = card.cycleHistory[0]?.untilPeriod;
                        if (lastChange && effectiveFrom <= lastChange)
                            throw new ConflictError(
                                `As datas já mudaram depois da fatura de ${formatPeriod(lastChange)}. Escolha uma fatura posterior.`,
                            );
                        // Invoices up to the month before keep the old days.
                        await tx.creditCardCycle.create({
                            data: {
                                userId,
                                cardId,
                                untilPeriod: previousPeriod(effectiveFrom),
                                closingDay: card.closingDay,
                                dueDay: card.dueDay,
                            },
                        });
                    }
                }
                return tx.creditCard.update({
                    where: { id: cardId, userId },
                    data,
                });
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
    );
}

function formatPeriod(period: string) {
    const [year, month] = period.split('-').map(Number);
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(year, month - 1, 1)),
    );
}

export async function getUserCardInvoice(database: CardDatabase, userId: string, cardId: string, period: string) {
    requireOwner(userId, cardId);

    const card = await database.creditCard.findFirst({
        where: { id: cardId, userId },
        select: {
            id: true,
            closingDay: true,
            dueDay: true,
            cycleHistory: { select: { untilPeriod: true, closingDay: true, dueDay: true } },
        },
    });

    if (!card) {
        throw new NotFoundError('Card not found');
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
        throw new ValidationError('Invalid invoice period');
    }

    const [year, month] = period.split('-').map(Number);
    const afterPreviousMonth = new Date(Date.UTC(year, month - 2, 1));
    const afterInvoiceMonth = new Date(Date.UTC(year, month, 1));
    const earliestInstallment = new Date(Date.UTC(year, month - 121, 1));

    const [purchases, expenses] = await Promise.all([
        database.transaction.findMany({
            where: {
                userId,
                cardId,
                occurredAt: { gte: afterPreviousMonth, lt: afterInvoiceMonth },
            },
            select: {
                id: true,
                description: true,
                amountInCents: true,
                occurredAt: true,
                isFixed: true,
            },
        }),
        database.expense.findMany({
            where: {
                userId,
                cardId,
                paymentMethod: 'CREDIT',
                // Archived records are out of the history and of every total (the month ledger too).
                archivedAt: null,
                OR: [
                    { date: { gte: earliestInstallment, lt: afterInvoiceMonth } },
                    { date: null, createdAt: { gte: earliestInstallment, lt: afterInvoiceMonth } },
                    // A fixed expense charges every invoice since it started.
                    { type: 'FIXED', date: { lt: afterInvoiceMonth } },
                    { type: 'FIXED', date: null, createdAt: { lt: afterInvoiceMonth } },
                ],
            },
            select: {
                id: true,
                description: true,
                amountInCents: true,
                installments: true,
                type: true,
                endsOn: true,
                date: true,
                createdAt: true,
                linkedTransactionId: true,
                category: { select: { name: true } },
            },
        }),
    ]);

    return buildCardInvoice(card, period, purchases, expenses);
}

export async function linkManualCardExpense(
    database: CardDatabase,
    userId: string,
    expenseId: string,
    transactionId: string,
) {
    requireOwner(userId, expenseId);

    if (!transactionId.trim()) {
        throw new Error('Transaction ID is required');
    }

    const [expense, transaction] = await Promise.all([
        database.expense.findFirst({
            where: { id: expenseId, userId },
            select: {
                id: true,
                cardId: true,
                paymentMethod: true,
                linkedTransactionId: true,
                installments: true,
            },
        }),
        database.transaction.findFirst({
            where: { id: transactionId, userId },
            select: { id: true, cardId: true },
        }),
    ]);

    if (!expense || !transaction) {
        throw new NotFoundError('Record not found');
    }

    if (
        expense.paymentMethod !== 'CREDIT' ||
        expense.installments !== 1 ||
        !expense.cardId ||
        expense.cardId !== transaction.cardId
    ) {
        throw new ValidationError('Card mismatch');
    }

    return database.expense.update({
        where: { id: expenseId, userId },
        data: { linkedTransactionId: transactionId },
    });
}
