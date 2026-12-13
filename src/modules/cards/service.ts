import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { buildCardInvoice } from './invoice';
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

export async function configureCardCycle(
    database: CardDatabase,
    userId: string,
    cardId: string,
    input: z.input<typeof billingCycleSchema>,
) {
    requireOwner(userId, cardId);
    const parsed = billingCycleSchema
        .extend({ name: z.string().trim().min(1).max(100).optional(), creditLimitInCents: limitSchema })
        .parse(input);
    const { creditLimitInCents, ...fields } = parsed;
    const data = {
        ...fields,
        ...(creditLimitInCents === undefined
            ? {}
            : { creditLimitInCents: creditLimitInCents === null ? null : BigInt(creditLimitInCents) }),
    };

    const card = await database.creditCard.findFirst({
        where: { id: cardId, userId },
        select: { id: true, closingDay: true, dueDay: true },
    });

    if (!card) {
        throw new NotFoundError('Card not found');
    }

    if ((card.closingDay !== data.closingDay || card.dueDay !== data.dueDay) && card.closingDay && card.dueDay) {
        const [transactions, expenses] = await Promise.all([
            database.transaction.count({ where: { userId, cardId } }),
            database.expense.count({ where: { userId, cardId, paymentMethod: 'CREDIT' } }),
        ]);
        if (transactions || expenses)
            throw new ConflictError(
                'O fechamento e o vencimento não podem mudar depois que o cartão tem compras: as faturas já registradas mudariam de mês.',
            );
    }
    return database.creditCard.update({
        where: { id: cardId, userId },
        data,
    });
}

export async function getUserCardInvoice(database: CardDatabase, userId: string, cardId: string, period: string) {
    requireOwner(userId, cardId);

    const card = await database.creditCard.findFirst({
        where: { id: cardId, userId },
        select: {
            id: true,
            closingDay: true,
            dueDay: true,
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
                OR: [
                    { date: { gte: earliestInstallment, lt: afterInvoiceMonth } },
                    { date: null, createdAt: { gte: earliestInstallment, lt: afterInvoiceMonth } },
                ],
            },
            select: {
                id: true,
                description: true,
                amountInCents: true,
                installments: true,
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
