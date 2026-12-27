import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { getUserCardInvoice } from './service';
import { shiftPeriod } from '@/lib/period';

type Database = Pick<PrismaClient, 'creditCard' | 'expense' | 'bankConnection' | 'invoicePayment'>;

export const paymentsSchema = z
    .array(
        z
            .object({
                id: z.string().trim().min(8).max(128),
                paidAt: z.iso.date(),
                amountInCents: z
                    .string()
                    .regex(/^[1-9][0-9]*$/)
                    .max(18),
            })
            .strict(),
    )
    .max(50);

export type Payment = { id: string; paidAt: string; amountInCents: bigint };

export type PaymentMatchStatus =
    /** The payments settle the previous invoice. */
    | 'SETTLES'
    /** They cover only part of it. */
    | 'PARTIAL'
    /** They are more than the invoice has left: some of its purchases are probably missing. */
    | 'EXCEEDS'
    /** The previous invoice has no charges recorded. */
    | 'NO_INVOICE'
    /** Every payment is already recorded, or the invoice is already paid. */
    | 'RECORDED';

/**
 * What the payments printed in an imported invoice mean for the one before it.
 * `balanceInCents` is what the previous invoice still has to pay.
 *
 * A payment recorded by hand with the same amount is the same payment, whatever
 * its date. When one line alone settles the invoice, the others are left out:
 * they are early payments of the invoice being imported.
 */
export function matchPayments(
    payments: Payment[],
    invoice: { hasLines: boolean; totalInCents: bigint },
    recorded: { idempotencyKey: string; amountInCents: bigint }[],
): { status: PaymentMatchStatus; balanceInCents: bigint; payments: Payment[] } {
    const unmatched = [...recorded];
    const take = (matches: (item: (typeof recorded)[number]) => boolean) => {
        const index = unmatched.findIndex(matches);
        if (index >= 0) unmatched.splice(index, 1);
        return index >= 0;
    };
    // By id first, so a line never uses up the record of an identical one.
    const pending = payments
        .filter((payment) => !take((item) => item.idempotencyKey === payment.id))
        .filter((payment) => !take((item) => item.amountInCents === payment.amountInCents));
    const balanceInCents = invoice.totalInCents - recorded.reduce((sum, p) => sum + p.amountInCents, BigInt(0));

    if (pending.length === 0) return { status: 'RECORDED', balanceInCents, payments: [] };
    if (!invoice.hasLines) return { status: 'NO_INVOICE', balanceInCents, payments: pending };
    if (recorded.length > 0 && balanceInCents <= BigInt(0)) return { status: 'RECORDED', balanceInCents, payments: [] };

    const exact = pending.find((payment) => payment.amountInCents === balanceInCents);
    if (exact) return { status: 'SETTLES', balanceInCents, payments: [exact] };
    const paid = pending.reduce((sum, payment) => sum + payment.amountInCents, BigInt(0));
    if (paid === balanceInCents) return { status: 'SETTLES', balanceInCents, payments: pending };
    return { status: paid < balanceInCents ? 'PARTIAL' : 'EXCEEDS', balanceInCents, payments: pending };
}

/**
 * Compares the payments read from the invoice of `period` with the previous
 * invoice of the same card. Read-only: the user confirms in the import dialog,
 * which records them like any other invoice payment, with the line's id as the
 * idempotency key, or keeps them for later when there is no invoice
 * (payment-notices.ts).
 */
export async function matchImportedPayments(
    database: Database,
    userId: string,
    cardId: string,
    period: string,
    input: unknown,
) {
    const payments = paymentsSchema
        .parse(input)
        .map((payment) => ({ ...payment, amountInCents: BigInt(payment.amountInCents) }));
    const previous = shiftPeriod(period, -1);
    // Checks the owner and the period format.
    const invoice = await getUserCardInvoice(database, userId, cardId, previous);
    const recorded = await database.invoicePayment.findMany({
        where: { userId, cardId, period: previous },
        select: { idempotencyKey: true, amountInCents: true },
    });
    return {
        period: previous,
        ...matchPayments(
            payments,
            { hasLines: invoice.lines.length > 0, totalInCents: invoice.totalInCents },
            recorded,
        ),
    };
}
