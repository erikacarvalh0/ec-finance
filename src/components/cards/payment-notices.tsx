import { prisma } from '@/lib/prisma';
import { listPaymentNotices } from '@/modules/cards/payment-notices';
import { PaymentNotice } from './payment-notice';

/** The month's invoices that were paid, according to the next invoice, but have no purchases or no payment here. */
export async function PaymentNotices({
    userId,
    period,
    cardIds,
    onInvoicePage = false,
}: {
    userId: string;
    period: string;
    cardIds?: string[];
    onInvoicePage?: boolean;
}) {
    const notices = await listPaymentNotices(prisma, userId, period, cardIds);
    return notices.map((notice) => (
        <PaymentNotice
            key={notice.cardId}
            onInvoicePage={onInvoicePage}
            notice={{
                ...notice,
                amountInCents: notice.amountInCents.toString(),
                balanceInCents: notice.balanceInCents.toString(),
            }}
        />
    ));
}
