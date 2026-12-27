import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { getUserCardInvoice } from './service';
import { summarizeInvoicePayments } from './payments';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { requireRoom } from '@/lib/account-limits';
import { parseCents } from '@/lib/money';
import { utcDate } from '@/lib/period';
import { getInvoiceClosingDate, invoiceMonth } from './invoice';

export type PaymentDatabase = Pick<PrismaClient, 'creditCard' | 'expense' | 'bankConnection' | 'invoicePayment'>;

const paymentSchema = z.object({
    amountInCents: z
        .string()
        .regex(/^[1-9][0-9]*$/)
        .max(18),
    paidAt: z.iso.date(),
    idempotencyKey: z.string().trim().min(8).max(128),
});

export type InvoicePaymentInput = z.input<typeof paymentSchema>;

export async function getInvoicePaymentSummary(
    database: PaymentDatabase,
    userId: string,
    cardId: string,
    period: string,
    now = new Date(),
) {
    if (!userId.trim() || !cardId.trim()) {
        throw new Error('Authenticated user and card ID are required');
    }

    const invoice = await getUserCardInvoice(database, userId, cardId, period);
    const card = await database.creditCard.findFirst({
        where: { id: cardId, userId },
        select: { id: true, closingDay: true },
    });

    if (!card?.closingDay) {
        throw new ValidationError('Card billing cycle is not configured');
    }

    const payments = await database.invoicePayment.findMany({
        where: { userId, cardId, period },
        orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }],
        select: {
            id: true,
            amountInCents: true,
            paidAt: true,
            createdAt: true,
        },
    });

    return {
        invoice,
        payments,
        summary: summarizeInvoicePayments(invoice, payments, now, getInvoiceClosingDate(period, invoice.closingDay)),
    };
}

export async function recordInvoicePayment(
    database: PaymentDatabase,
    userId: string,
    cardId: string,
    period: string,
    input: InvoicePaymentInput,
) {
    if (!userId.trim() || !cardId.trim()) {
        throw new Error('Authenticated user and card ID are required');
    }

    invoiceMonth(period);
    const payload = paymentSchema.parse(input);
    const amountInCents = parseCents(payload.amountInCents);

    const existing = await database.invoicePayment.findUnique({
        where: {
            userId_cardId_idempotencyKey: {
                userId,
                cardId,
                idempotencyKey: payload.idempotencyKey,
            },
        },
    });

    if (existing) {
        if (
            existing.period !== period ||
            existing.amountInCents !== amountInCents ||
            existing.paidAt.toISOString().slice(0, 10) !== payload.paidAt
        ) {
            throw new ConflictError('Payment request key already used');
        }

        return existing;
    }

    const { summary } = await getInvoicePaymentSummary(database, userId, cardId, period);

    if (amountInCents > summary.balanceInCents) {
        throw new ConflictError('Payment exceeds remaining invoice balance');
    }

    await requireRoom(database, userId, 'invoicePayment');
    return database.invoicePayment.create({
        data: {
            userId,
            cardId,
            period,
            idempotencyKey: payload.idempotencyKey,
            amountInCents,
            paidAt: utcDate(payload.paidAt),
        },
    });
}

/** Removes one manual payment of the owner's invoice; the invoice balance goes back up by its amount. */
export async function deleteInvoicePayment(
    database: Pick<PrismaClient, 'invoicePayment'>,
    userId: string,
    cardId: string,
    period: string,
    paymentId: string,
) {
    if (!userId.trim() || !cardId.trim() || !paymentId.trim()) {
        throw new Error('Authenticated user, card ID and payment ID are required');
    }

    invoiceMonth(period);
    const { count } = await database.invoicePayment.deleteMany({ where: { id: paymentId, userId, cardId, period } });

    if (count === 0) {
        throw new NotFoundError('Payment not found');
    }
}
