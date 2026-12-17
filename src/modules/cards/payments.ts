export type InvoicePaymentStatus = 'OPEN' | 'CLOSED' | 'PARTIALLY_PAID' | 'PAID';

export interface InvoicePaymentSummary {
    status: InvoicePaymentStatus;
    totalInCents: bigint;
    paidInCents: bigint;
    /** What is left to pay; never negative. */
    balanceInCents: bigint;
    /** Payments beyond the total: a purchase was removed, or is missing, after they were recorded. */
    overpaidInCents: bigint;
}

export function summarizeInvoicePayments(
    invoice: { totalInCents: bigint; dueDate: Date; period: string },
    payments: Array<{ amountInCents: bigint }>,
    now: Date,
    closingDate: Date,
): InvoicePaymentSummary {
    const paidInCents = payments.reduce((sum, payment) => sum + payment.amountInCents, BigInt(0));

    const difference = invoice.totalInCents - paidInCents;
    const balanceInCents = difference > BigInt(0) ? difference : BigInt(0);
    // An invoice of credits only has a negative total and nothing paid.
    const overpaidInCents = paidInCents > BigInt(0) && difference < BigInt(0) ? -difference : BigInt(0);
    let status: InvoicePaymentStatus = 'OPEN';

    if (paidInCents > BigInt(0) && balanceInCents === BigInt(0)) {
        status = 'PAID';
    } else if (paidInCents > BigInt(0)) {
        status = 'PARTIALLY_PAID';
    } else if (now.getTime() >= closingDate.getTime()) {
        status = 'CLOSED';
    }

    return {
        status,
        totalInCents: invoice.totalInCents,
        paidInCents,
        balanceInCents,
        overpaidInCents,
    };
}
