import { formatDate, formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import type { PaymentMatchStatus } from '@/modules/cards/imported-payments';
import type { ImportedPayment } from '@/modules/transactions/invoice-rows';
import styles from './invoice-import.module.css';
import { utcDate } from '@/lib/period';

/** The answer of `/api/cards/[id]/invoices/[period]/imported-payments`. */
export type PaymentMatch = {
    /** The previous invoice (YYYY-MM). */
    period: string;
    status: PaymentMatchStatus;
    balanceInCents: string;
    payments: ImportedPayment[];
};

/** Compares the payments in the file with the previous invoice. A failure never blocks the import itself. */
export async function fetchPaymentMatch(cardId: string, period: string, payments: ImportedPayment[]) {
    try {
        const response = await sendJson(`/api/cards/${cardId}/invoices/${period}/imported-payments`, {
            body: payments,
            errorMessage: 'Não foi possível conferir o pagamento da fatura anterior.',
        });
        return (await response.json()) as PaymentMatch;
    } catch {
        return null;
    }
}

/** Records the payments on the previous invoice; returns the confirmation message. */
export async function recordPayments(cardId: string, { period, status, payments }: PaymentMatch) {
    for (const { id, paidAt, amountInCents } of payments) {
        await sendJson(`/api/cards/${cardId}/invoices/${period}/payments`, {
            body: { amountInCents, paidAt, idempotencyKey: id },
            errorMessage: `Não foi possível registrar o pagamento da fatura de ${formatMonth(period)}. Registre-o na página dela.`,
            preferApiError: false,
        });
    }
    return status === 'SETTLES'
        ? `Fatura de ${formatMonth(period)} marcada como paga.`
        : `Pagamento da fatura de ${formatMonth(period)} registrado.`;
}

/** Keeps the payments of an invoice without purchases, for the notice on its month; returns the confirmation message. */
export async function keepForLater(cardId: string, importedPeriod: string, { period, payments }: PaymentMatch) {
    await sendJson(`/api/cards/${cardId}/invoices/${importedPeriod}/imported-payments`, {
        method: 'PUT',
        body: payments,
        errorMessage: `Não foi possível salvar o aviso da fatura de ${formatMonth(period)}.`,
        preferApiError: false,
    });
    return `O aviso aparece em Despesas e em Cartões, em ${formatMonth(period)}.`;
}

/** What the import does with the payment of the previous invoice found in the file. */
export function PreviousPayment({
    match,
    checked,
    disabled,
    onChange,
}: {
    match: PaymentMatch;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}) {
    const { status, payments } = match;
    const month = formatMonth(match.period);
    const balance = BigInt(match.balanceInCents);
    const total = payments.reduce((sum, payment) => sum + BigInt(payment.amountInCents), BigInt(0));
    const dates = payments.map(({ paidAt }) => formatDate(utcDate(paidAt))).join(' e ');
    const paid = `${formatCurrency(total)} em ${dates}`;

    if (status === 'RECORDED') {
        return <p className={styles.note}>O pagamento da fatura de {month} já está registrado.</p>;
    }
    if (status === 'EXCEEDS') {
        return (
            <p className={styles.warning}>
                O arquivo mostra {paid} pagos na fatura de {month}, mas aqui faltam só {formatCurrency(balance)} para
                quitá-la. Podem faltar compras nessa fatura: o pagamento não será registrado.
            </p>
        );
    }
    return (
        <label className={styles.payment}>
            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(event) => onChange(event.target.checked)}
            />
            <span>
                {status === 'NO_INVOICE'
                    ? `A fatura de ${month} foi paga (${paid}), mas não tem lançamentos aqui. Avisar nas despesas desse mês que falta importá-la`
                    : status === 'SETTLES'
                      ? `Marcar a fatura de ${month} como paga (${paid})`
                      : `Registrar um pagamento parcial na fatura de ${month} (${paid}; faltam ${formatCurrency(balance - total)})`}
            </span>
        </label>
    );
}
