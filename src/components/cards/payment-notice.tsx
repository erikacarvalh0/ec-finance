'use client';

import { Button } from '@/components/ecds-v1/compat';
import { Notice } from '@/components/notice';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { formatDate, formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import type { PaymentNotice as NoticeData } from '@/modules/cards/payment-notices';
import { InvoiceImport } from './invoice-import';
import styles from './payment-notice.module.css';
import { utcDate } from '@/lib/period';

type Serialized = Omit<NoticeData, 'amountInCents' | 'balanceInCents'> & {
    amountInCents: string;
    balanceInCents: string;
};

/** "Vimos que a fatura de novembro foi paga": import it, record what is known, or dismiss. */
export function PaymentNotice({ notice }: { notice: Serialized }) {
    const { pending, error, run } = useSubmitAction();
    const { cardId, cardName, period, status } = notice;
    const url = `/api/cards/${cardId}/invoices/${period}/payment-notice`;
    const amount = formatCurrency(BigInt(notice.amountInCents));
    const dates = notice.paidAt.map((date) => formatDate(utcDate(date))).join(' e ');

    const settle = (registerTotal: boolean) =>
        run(async () => {
            await sendJson(url, {
                body: { registerTotal },
                errorMessage: 'Não foi possível registrar. Recarregue a página e tente de novo.',
                preferApiError: false,
            });
            // Returned: announced by the shared confirmation.
            return registerTotal ? 'Pagamento e total da fatura registrados.' : 'Pagamento registrado.';
        });
    const dismiss = () =>
        run(async () => {
            await sendJson(url, {
                method: 'DELETE',
                errorMessage: 'Não foi possível dispensar o aviso.',
                preferApiError: false,
            });
            return 'Aviso dispensado.';
        });

    return (
        <Notice tone="info">
            <p>
                Vimos que a fatura de {formatMonth(period)} do cartão {cardName} foi paga: {amount} em {dates}.{' '}
                {status === 'NO_INVOICE' &&
                    'Importe a fatura para trazer as compras, ou registre só o total: uma despesa sem categoria, trocada pelas compras se você importar a fatura depois.'}
                {status === 'PARTIAL' &&
                    `É menos do que os ${formatCurrency(BigInt(notice.balanceInCents))} em aberto aqui.`}
                {status === 'EXCEEDS' &&
                    `Aqui faltam só ${formatCurrency(BigInt(notice.balanceInCents))}: podem faltar compras nessa fatura.`}
            </p>
            <div className={styles.actions}>
                {(status === 'NO_INVOICE' || status === 'EXCEEDS') && (
                    <InvoiceImport cardId={cardId} period={period} closingDay={notice.closingDay} />
                )}
                {status === 'NO_INVOICE' && (
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => void settle(true)}>
                        Registrar só o total
                    </Button>
                )}
                {(status === 'SETTLES' || status === 'PARTIAL') && (
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => void settle(false)}>
                        {status === 'SETTLES' ? 'Marcar como paga' : 'Registrar pagamento parcial'}
                    </Button>
                )}
                <Button type="button" variant="secondary" disabled={pending} onClick={() => void dismiss()}>
                    Dispensar
                </Button>
            </div>
            <p role="alert">{error}</p>
        </Notice>
    );
}
