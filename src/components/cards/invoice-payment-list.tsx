'use client';

import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { formatCurrency } from '@/lib/money';

import type { InvoicePaymentItem } from './invoice-payment-item';
import { formatDate } from '@/lib/format';
import { EmptyState } from '@/components/empty-state';

/** Manual invoice payments, including ones just registered in the form (see live-list). */
export function InvoicePaymentList({
    cardId,
    period,
    payments: serverPayments,
}: {
    cardId: string;
    period: string;
    payments: InvoicePaymentItem[];
}) {
    const payments = useLiveItems(LIVE_LISTS.invoicePayments(cardId, period), serverPayments);
    return (
        <>
            {payments.length === 0 && <EmptyState compact message="Nenhum pagamento registrado." />}
            <ul className="valuation-history">
                {payments.map((payment) => (
                    <li key={payment.id}>
                        {formatDate(new Date(payment.paidAt + 'T00:00:00Z'))}
                        {' — '}
                        {formatCurrency(BigInt(payment.amountInCents))}
                    </li>
                ))}
            </ul>
        </>
    );
}
