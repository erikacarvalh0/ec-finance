import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { formatMonth } from '@/lib/format';
import { invoicePeriodFor, previousPeriod } from './cycles';
import { matchPayments, paymentsSchema, type PaymentMatchStatus } from './imported-payments';
import { recordInvoicePayment, type PaymentDatabase } from './payment-service';
import { getUserCardInvoice } from './service';

// Payments printed in an imported invoice for a previous one without purchases. They are kept
// apart from the real payments and shown on that month until the user imports the invoice,
// records only its total, or dismisses the notice. Nothing marks them as used: once recorded
// as an invoice payment (same key) they stop matching, and come back if that payment is deleted.

type Database = PaymentDatabase & Pick<PrismaClient, 'importedInvoicePayment'>;

export type PaymentNotice = {
    cardId: string;
    cardName: string;
    period: string;
    /** The invoice's own closing day, to import it. */
    closingDay: number;
    status: Exclude<PaymentMatchStatus, 'RECORDED'>;
    /** What the payments add up to. */
    amountInCents: bigint;
    paidAt: string[];
    balanceInCents: bigint;
};

/** Keeps the payments read from the invoice of `importedPeriod`, which belong to the one before it. */
export async function keepImportedPayments(
    database: Pick<PrismaClient, 'creditCard' | 'importedInvoicePayment' | '$transaction'>,
    userId: string,
    cardId: string,
    importedPeriod: string,
    input: unknown,
) {
    if (
        !z
            .string()
            .regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/)
            .safeParse(importedPeriod).success
    )
        throw new ValidationError('Invalid invoice period');
    const payments = paymentsSchema.parse(input);
    const card = await database.creditCard.findFirst({ where: { id: cardId, userId }, select: { id: true } });
    if (!card) throw new NotFoundError('Card not found');
    const period = previousPeriod(importedPeriod);
    await database.$transaction(
        payments.map(({ id, paidAt, amountInCents }) =>
            database.importedInvoicePayment.upsert({
                where: { cardId_importKey: { cardId, importKey: id } },
                create: {
                    userId,
                    cardId,
                    period,
                    importKey: id,
                    amountInCents: BigInt(amountInCents),
                    paidAt: new Date(`${paidAt}T00:00:00.000Z`),
                },
                // Asked for again: a dismissed notice comes back.
                update: { period, dismissedAt: null },
            }),
        ),
    );
}

async function matchKept(database: Database, userId: string, cardId: string, period: string) {
    const [kept, recorded, invoice] = await Promise.all([
        database.importedInvoicePayment.findMany({
            where: { userId, cardId, period, dismissedAt: null },
            orderBy: [{ paidAt: 'asc' }, { importKey: 'asc' }],
        }),
        database.invoicePayment.findMany({
            where: { userId, cardId, period },
            select: { idempotencyKey: true, amountInCents: true },
        }),
        getUserCardInvoice(database, userId, cardId, period),
    ]);
    return {
        invoice,
        ...matchPayments(
            kept.map((item) => ({
                id: item.importKey,
                paidAt: item.paidAt.toISOString().slice(0, 10),
                amountInCents: item.amountInCents,
            })),
            { hasLines: invoice.lines.length > 0, totalInCents: invoice.totalInCents },
            recorded,
        ),
    };
}

/** The notices of a month's invoices, for all the user's cards or only `cardIds`. */
export async function listPaymentNotices(
    database: Database,
    userId: string,
    period: string,
    cardIds?: string[],
): Promise<PaymentNotice[]> {
    const cards = await database.creditCard.findMany({
        where: {
            userId,
            // Without its days a card has no invoices.
            closingDay: { not: null },
            dueDay: { not: null },
            importedPayments: { some: { period, dismissedAt: null } },
            ...(cardIds ? { id: { in: cardIds } } : {}),
        },
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const notices = await Promise.all(
        cards.map(async (card) => {
            const { invoice, status, payments, balanceInCents } = await matchKept(database, userId, card.id, period);
            if (status === 'RECORDED') return [];
            return [
                {
                    cardId: card.id,
                    cardName: card.name,
                    period,
                    closingDay: invoice.closingDay,
                    status,
                    amountInCents: payments.reduce((sum, payment) => sum + payment.amountInCents, BigInt(0)),
                    paidAt: payments.map((payment) => payment.paidAt),
                    balanceInCents,
                },
            ];
        }),
    );
    return notices.flat();
}

/** The day before the invoice closes: the last one whose purchases fall in it. */
export function lastPurchaseDay(period: string, closingDay: number) {
    const [year, month] = period.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1, Math.min(closingDay, lastDay) - 1));
}

/**
 * Records the kept payments on their invoice. With `registerTotal`, an invoice
 * without purchases first gets one expense with the amount paid; importing the
 * invoice later replaces it (see transactions/import.ts). Must run in a
 * Serializable transaction.
 */
export async function settlePaymentNotice(
    database: Database,
    userId: string,
    cardId: string,
    period: string,
    input: unknown,
) {
    const { registerTotal } = z.object({ registerTotal: z.boolean() }).strict().parse(input);
    const { status, payments, invoice } = await matchKept(database, userId, cardId, period);
    // The page may be out of date: never do something other than what it offered.
    if (registerTotal ? status !== 'NO_INVOICE' : status !== 'SETTLES' && status !== 'PARTIAL')
        throw new ConflictError('The invoice changed; reload the page');

    if (registerTotal) {
        const card = await database.creditCard.findFirstOrThrow({
            where: { id: cardId, userId },
            select: {
                closingDay: true,
                dueDay: true,
                cycleHistory: { select: { untilPeriod: true, closingDay: true, dueDay: true } },
            },
        });
        const date = lastPurchaseDay(period, invoice.closingDay);
        const cycle = { closingDay: card.closingDay!, dueDay: card.dueDay!, cycleHistory: card.cycleHistory };
        if (invoicePeriodFor(cycle, date) !== period) throw new ValidationError('Invoice without purchase days');
        // An archived one no longer counts; it would only block the new one.
        await database.expense.deleteMany({ where: { userId, cardId, invoiceTotalFor: period } });
        await database.expense.create({
            data: {
                userId,
                cardId,
                invoiceTotalFor: period,
                description: `Fatura de ${formatMonth(period)}`,
                amountInCents: payments.reduce((sum, payment) => sum + payment.amountInCents, BigInt(0)),
                paymentMethod: 'CREDIT',
                type: 'VARIABLE',
                date,
            },
        });
    }
    for (const payment of payments) {
        await recordInvoicePayment(database, userId, cardId, period, {
            amountInCents: payment.amountInCents.toString(),
            paidAt: payment.paidAt,
            idempotencyKey: payment.id,
        });
    }
}

export async function dismissPaymentNotice(
    database: Pick<PrismaClient, 'importedInvoicePayment'>,
    userId: string,
    cardId: string,
    period: string,
) {
    const { count } = await database.importedInvoicePayment.updateMany({
        where: { userId, cardId, period, dismissedAt: null },
        data: { dismissedAt: new Date() },
    });
    if (count === 0) throw new NotFoundError('Notice not found');
}
