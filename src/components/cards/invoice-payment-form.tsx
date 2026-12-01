'use client';

import { currentDate } from '@/lib/local-date';
import { useRef, type FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { parseReaisToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import { usePushLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { invoicePaymentItem, type InvoicePaymentItem } from './invoice-payment-item';

export function InvoicePaymentForm({
    cardId,
    period,
    remainingInCents,
}: {
    cardId: string;
    period: string;
    remainingInCents: string;
}) {
    const submit = useSubmitAction();
    const pushPayments = usePushLiveItems<InvoicePaymentItem>(LIVE_LISTS.invoicePayments(cardId, period));
    // Reused across retries so a payment is not registered twice.
    const requestKey = useRef<string | null>(null);

    function toCents(value: string) {
        const cents = parseReaisToCents(value);

        if (cents === null) {
            throw new Error('Informe um valor válido com até duas casas decimais.');
        }

        if (cents <= BigInt(0) || cents > BigInt(remainingInCents)) {
            throw new Error('O pagamento deve ser maior que zero e não ultrapassar o saldo.');
        }

        return cents.toString();
    }

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;

        await submit.run(async () => {
            const values = new FormData(form);
            const amountInCents = toCents(String(values.get('amount')));
            const paidAt = String(values.get('paidAt'));

            if (!requestKey.current) {
                requestKey.current = crypto.randomUUID();
            }

            const response = await sendJson(
                `/api/cards/${encodeURIComponent(cardId)}/invoices/${period}/payments`,
                {
                    body: { amountInCents, paidAt, idempotencyKey: requestKey.current },
                    errorMessage: 'Não foi possível registrar o pagamento.',
                },
            );

            requestKey.current = null;
            // Shown in the list right away; the refresh still updates the totals (see live-list).
            const created = await response.json().catch(() => null) as { payment?: InvoicePaymentItem } | null;
            if (created?.payment) pushPayments([invoicePaymentItem(created.payment)]);
            form.reset();
            return 'Pagamento registrado.';
        });
    }

    return (
        <form onChange={submit.clear} onSubmit={onSubmit} className="finance-form">
            <label>
                Valor pago (R$)
                <Input
                    name="amount"
                    inputMode="decimal"
                    placeholder="150,00"
                    required
                />
            </label>
            <label>
                Data do pagamento
                <Input
                    name="paidAt"
                    type="date"
                    defaultValue={currentDate()}
                    required
                />
            </label>
            <Button type="submit" disabled={submit.pending}>
                Registrar pagamento
            </Button>
            <span role="alert">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
