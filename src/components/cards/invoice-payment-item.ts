// Plain module (not 'use client'): the invoice page calls it on the server.

/** `paidAt` is YYYY-MM-DD and is also the sort key (the list is oldest first). */
export type InvoicePaymentItem = { id: string; paidAt: string; amountInCents: string; order: string };

export function invoicePaymentItem(payment: { id: string; paidAt: string; amountInCents: string }): InvoicePaymentItem {
    return { ...payment, order: payment.paidAt };
}
