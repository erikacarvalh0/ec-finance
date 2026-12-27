'use client';

import { useRef, useState, type ComponentProps } from 'react';
import { useRouter } from 'next/navigation';
import { Form } from '@erikacarvalho/design-system/Form';
import { Button } from '@/components/ecds-v1/compat';
import { AppDialog } from '@/components/app-dialog';
import { DataTable } from '@/components/data-table';
import { DatePicker } from '@/components/DatePicker';
import { EmptyState } from '@/components/empty-state';
import { FormFeedback, useFormConfirmation } from '@/components/FormFeedback';
import { MoneyInput } from '@/components/form-kit/money-input';
import kit from '@/components/form-kit/fields.module.css';
import { useLiveItems, usePushLiveItems, useUpdateLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { RowActions } from '@/components/row-actions';
import { refreshServerData } from '@/components/server-render/watchdog';
import { formatDate } from '@/lib/format';
import { currentDate } from '@/lib/local-date';
import { formatCurrency, parseReaisToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import { invoicePaymentItem, type InvoicePaymentItem } from './invoice-payment-item';
import styles from './invoice-payments.module.css';
import { utcDate } from '@/lib/period';

/**
 * The manual payments of an invoice: a table (with "Excluir pagamento" in each
 * row's menu) and a dialog to register one, prefilled with the open balance.
 */
export function InvoicePayments({
    cardId,
    period,
    balanceInCents,
    payments: serverPayments,
}: {
    cardId: string;
    period: string;
    balanceInCents: string;
    payments: InvoicePaymentItem[];
}) {
    const key = LIVE_LISTS.invoicePayments(cardId, period);
    const payments = useLiveItems(key, serverPayments);
    const updatePayments = useUpdateLiveItems<InvoicePaymentItem>(key);
    const router = useRouter();
    const confirmation = useFormConfirmation();
    const [open, setOpen] = useState(false);
    const [error, setError] = useState('');
    const [deleting, setDeleting] = useState(false);
    const url = `/api/cards/${encodeURIComponent(cardId)}/invoices/${period}/payments`;

    async function remove(payment: InvoicePaymentItem) {
        if (deleting || !window.confirm('Excluir este pagamento? O saldo da fatura volta a incluir o valor.')) return;
        setDeleting(true);
        setError('');
        confirmation.clear();
        try {
            const response = await fetch(`${url}/${encodeURIComponent(payment.id)}`, { method: 'DELETE' });
            if (!response.ok) throw new Error();
            updatePayments({ remove: [payment.id] });
            confirmation.confirm('Pagamento excluído.');
            refreshServerData(router);
        } catch {
            setError('Não foi possível excluir o pagamento.');
        } finally {
            setDeleting(false);
        }
    }

    return (
        <>
            <header className={styles.header}>
                <h2>Pagamentos registrados</h2>
                {BigInt(balanceInCents) > BigInt(0) && (
                    <Button
                        type="button"
                        onClick={() => {
                            confirmation.clear();
                            setOpen(true);
                        }}
                    >
                        Registrar pagamento
                    </Button>
                )}
            </header>
            {payments.length === 0 ? (
                <EmptyState compact message="Nenhum pagamento registrado." />
            ) : (
                <DataTable label="Pagamentos da fatura">
                    <thead>
                        <tr>
                            <th scope="col">Data do pagamento</th>
                            <th scope="col" data-align="end">
                                Valor pago
                            </th>
                            <th scope="col" className={styles.actions}>
                                Ações
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {payments.map((payment) => {
                            const date = formatDate(utcDate(payment.paidAt));
                            return (
                                <tr key={payment.id}>
                                    <td>{date}</td>
                                    <td data-align="end">{formatCurrency(BigInt(payment.amountInCents))}</td>
                                    <td className={styles.actions}>
                                        <RowActions
                                            label={`Ações do pagamento de ${date}`}
                                            items={[
                                                {
                                                    label: 'Excluir pagamento',
                                                    onSelect: () => remove(payment),
                                                    disabled: deleting,
                                                },
                                            ]}
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </DataTable>
            )}
            <p className={kit.hint}>
                Registrados por você, aqui ou ao importar a fatura seguinte. Não são confirmações bancárias.
            </p>
            <p className={kit.feedback} role="alert">
                {error}
            </p>
            <FormFeedback message={confirmation.message} />
            {open && (
                <PaymentDialog
                    cardId={cardId}
                    period={period}
                    balanceInCents={balanceInCents}
                    onClose={() => setOpen(false)}
                    onSaved={() => {
                        setOpen(false);
                        confirmation.confirm('Pagamento registrado.');
                    }}
                />
            )}
        </>
    );
}

function PaymentDialog({
    cardId,
    period,
    balanceInCents,
    onClose,
    onSaved,
}: {
    cardId: string;
    period: string;
    balanceInCents: string;
    onClose: () => void;
    onSaved: () => void;
}) {
    const router = useRouter();
    const pushPayments = usePushLiveItems<InvoicePaymentItem>(LIVE_LISTS.invoicePayments(cardId, period));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const dirty = useRef(false);
    // Reused across retries so a payment is not registered twice.
    const requestKey = useRef<string | null>(null);
    const balance = BigInt(balanceInCents);

    function validateAmount(value: string) {
        const cents = parseReaisToCents(value);
        if (!value.trim()) return 'Campo obrigatório';
        if (cents === null) return 'Informe um valor válido.';
        if (cents <= BigInt(0) || cents > balance) return `Informe até ${formatCurrency(balance)}, o saldo da fatura.`;
    }

    const save: NonNullable<ComponentProps<typeof Form>['handleSubmit']> = async (values) => {
        if (busy) return;
        const amount = String(values.amount ?? '');
        const problem = validateAmount(amount);
        if (problem) {
            setError(problem);
            return;
        }
        setBusy(true);
        setError('');
        try {
            requestKey.current ??= crypto.randomUUID();
            const response = await sendJson(`/api/cards/${encodeURIComponent(cardId)}/invoices/${period}/payments`, {
                body: {
                    amountInCents: parseReaisToCents(amount)!.toString(),
                    paidAt: String(values.paidAt ?? ''),
                    idempotencyKey: requestKey.current,
                },
                errorMessage: 'Não foi possível registrar o pagamento.',
            });
            requestKey.current = null;
            // Shown in the table right away; the refresh still updates the totals (see live-list).
            const created = (await response.json().catch(() => null)) as { payment?: InvoicePaymentItem } | null;
            if (created?.payment) pushPayments([invoicePaymentItem(created.payment)]);
            refreshServerData(router);
            dirty.current = false;
            onSaved();
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Não foi possível registrar o pagamento.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <AppDialog title="Registrar pagamento" onClose={onClose} busy={busy} isDirty={() => dirty.current}>
            <p className={kit.intro}>O valor já vem com o saldo da fatura. Ajuste se pagou só uma parte.</p>
            <fieldset
                className={kit.plain}
                disabled={busy}
                onChange={() => {
                    dirty.current = true;
                    setError('');
                }}
            >
                <Form
                    customClass={[kit.fields, kit.two].join(' ')}
                    handleSubmit={save}
                    buttonText={busy ? 'Salvando…' : 'Registrar pagamento'}
                >
                    <MoneyInput
                        name="amount"
                        label="Valor pago"
                        defaultValueInCents={balanceInCents}
                        validate={validateAmount}
                    />
                    <DatePicker
                        name="paidAt"
                        label="Data do pagamento"
                        type="date"
                        required
                        defaultValue={currentDate()}
                    />
                </Form>
            </fieldset>
            <p className={kit.feedback} role="alert">
                {error}
            </p>
        </AppDialog>
    );
}
