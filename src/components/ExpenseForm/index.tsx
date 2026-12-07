'use client';
import { currentDate } from '@/lib/local-date';
import { FormFeedback } from '@/components/FormFeedback';
import { DatePicker } from '@/components/DatePicker';

import { useRef, useState, type ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { Accordion } from '@erikacarvalho/react/Accordion';
import { Input } from '@erikacarvalho/react/Input';
import { Select } from '@erikacarvalho/react/Select';
import { Form } from '@erikacarvalho/react/Form';
import { Card } from '@/components/ecds-v1/compat';
import { createExpenseAction, updateExpenseAction } from '@/app/(app)/expenses/actions';
import { toCents, useFeedback } from '@/components/finance/form-utils';
import { unwrapActionResult } from '@/lib/action-result';
import { usePushLiveItems, useUpdateLiveItems, withPendingActions } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import type { ExpenseTableRow } from '@/components/ExpenseTable';
import { validateAmount, validateDescription, validateInstallments } from './validation';
import styles from './index.module.css';

const paymentOptions = [
    { value: 'PIX', label: 'Pix' },
    { value: 'CREDIT', label: 'Crédito' },
    { value: 'DEBIT', label: 'Débito' },
    { value: 'AUTOMATIC_DEBIT', label: 'Débito automático' },
    { value: 'OTHER', label: 'Outros' },
];
const typeOptions = [
    { value: 'VARIABLE', label: 'Variável' },
    { value: 'FIXED', label: 'Fixa' },
];

export function ExpenseForm({
    cards = [],
    categories = [],
    monthlyExpenseCount = 0,
    record,
    onSuccess,
    onDirty,
}: {
    record?: {
        id: string;
        description: string;
        amountInCents: string;
        type: string;
        paymentMethod: string;
        date: string;
        firstDueDate: string;
        installments: number;
        endsOn: string;
        categoryId: string;
        cardId?: string;
    };
    monthlyExpenseCount?: number;
    onSuccess?: () => void;
    onDirty?: () => void;
    cards?: Array<{ id: string; name: string }>;
    categories?: Array<{ id: string; name: string }>;
}) {
    const feedback = useFeedback(record ? 'Alterações salvas.' : 'Despesa registrada com sucesso.');
    const searchParams = useSearchParams();
    const pushRows = usePushLiveItems<ExpenseTableRow>(LIVE_LISTS.expenses);
    const updateRows = useUpdateLiveItems<ExpenseTableRow>(LIVE_LISTS.expenses);
    const [paymentMethod, setPaymentMethod] = useState(record?.paymentMethod ?? 'PIX');
    const [type, setType] = useState(record?.type ?? 'VARIABLE');
    const [installments, setInstallments] = useState(record?.installments ?? 1);
    // Same calendar as the list's default month (lib/local-date).
    const today = currentDate();
    const first = record?.firstDueDate || today;
    const end = new Date(first + 'T00:00:00Z');
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCFullYear(end.getUTCFullYear() + 2);
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, last));
    const [revision, setRevision] = useState(0);
    const saving = useRef(false);

    function handlePaymentChange(value: string) {
        setPaymentMethod(value);
        if (!['PIX', 'CREDIT', 'OTHER'].includes(value)) setInstallments(1);
        onDirty?.();
    }

    const handleSubmit: NonNullable<ComponentProps<typeof Form>['handleSubmit']> = async (values) => {
        if (saving.current) return;
        saving.current = true;
        try {
            await feedback.save(
                async () => {
                    const payload = {
                        description: String(values.description).trim(),
                        amountInCents: toCents(String(values.amount)),
                        paymentMethod: String(values.paymentMethod),
                        type: String(values.type),
                        installments: ['PIX', 'CREDIT', 'OTHER'].includes(String(values.paymentMethod))
                            ? Number(values.installments || 1)
                            : 1,
                        ...(values.categoryId ? { categoryId: String(values.categoryId) } : {}),
                        ...(values.paymentMethod === 'CREDIT' && values.cardId
                            ? { cardId: String(values.cardId) }
                            : {}),
                        ...(values.date ? { date: String(values.date) } : {}),
                        ...(record
                            ? {
                                  endsOn:
                                      type === 'FIXED' && installments === 1
                                          ? String(values.endsOn || '') || null
                                          : null,
                              }
                            : {}),
                    };
                    // Server Actions return the revalidated page with the response,
                    // so no separate router.refresh() is needed. The history also
                    // shows the new or edited expense right away from the rows the
                    // action returns, without depending on that re-render.
                    if (record) {
                        const rows = unwrapActionResult(
                            await updateExpenseAction(record.id, payload, searchParams?.toString() ?? ''),
                            'Não foi possível atualizar a despesa.',
                        );
                        // Replaces the expense's rows (or drops them if it left the current filters).
                        if (rows)
                            updateRows({ remove: [record.id], upsert: withPendingActions<ExpenseTableRow>(rows) });
                    } else {
                        pushRows(
                            withPendingActions<ExpenseTableRow>(
                                unwrapActionResult(
                                    await createExpenseAction(payload, searchParams?.toString() ?? ''),
                                    'Não foi possível salvar a despesa.',
                                ),
                            ),
                        );
                    }
                    setPaymentMethod('PIX');
                    setRevision((previous) => previous + 1);
                    onSuccess?.();
                },
                { refresh: 'action' },
            );
        } finally {
            saving.current = false;
        }
    };

    const fields = (
        <div aria-busy={feedback.saving}>
            <fieldset
                onChange={(event) => {
                    feedback.clear();
                    onDirty?.();
                    if (event.target instanceof HTMLInputElement && event.target.name === 'installments')
                        setInstallments(Number(event.target.value));
                }}
                disabled={feedback.saving}
                className={styles['expense-form__fields']}
            >
                <Form
                    key={revision}
                    customClass={styles['expense-form']}
                    handleSubmit={handleSubmit}
                    buttonText={record ? 'Salvar alterações' : 'Salvar'}
                >
                    <Input
                        name="description"
                        label="Descrição"
                        defaultValue={record?.description ?? ''}
                        isRequired
                        validate={validateDescription}
                        customClass={styles['expense-form__description']}
                    />
                    <Input
                        name="amount"
                        label="Valor (R$)"
                        defaultValue={record ? (Number(record.amountInCents) / 100).toFixed(2) : ''}
                        isRequired
                        validate={validateAmount}
                    />
                    <Select
                        name="type"
                        label="Tipo"
                        options={typeOptions}
                        defaultValue={record?.type ?? 'VARIABLE'}
                        isRequired
                        onValueChange={setType}
                    />
                    <Select
                        name="categoryId"
                        label="Categoria (opcional)"
                        options={[
                            { value: '', label: 'Sem categoria' },
                            ...categories.map((category) => ({ value: category.id, label: category.name })),
                        ]}
                        defaultValue={record?.categoryId ?? ''}
                    />
                    <Select
                        name="paymentMethod"
                        label="Forma de pagamento"
                        options={paymentOptions}
                        defaultValue={record?.paymentMethod ?? 'PIX'}
                        isRequired
                        onValueChange={handlePaymentChange}
                    />
                    {['PIX', 'CREDIT', 'OTHER'].includes(paymentMethod) ? (
                        <Input
                            name="installments"
                            label="Parcelas"
                            type="number"
                            defaultValue={String(record?.installments ?? 1)}
                            isRequired
                            validate={validateInstallments}
                        />
                    ) : (
                        <></>
                    )}
                    <DatePicker
                        name="date"
                        label="Data"
                        type="date"
                        defaultValue={record?.date || today}
                        customClass={styles['expense-form__date']}
                    />
                    {paymentMethod === 'CREDIT' ? (
                        <Select
                            name="cardId"
                            label="Cartão (opcional)"
                            options={[
                                { value: '', label: 'Sem cartão associado' },
                                ...cards.map((card) => ({ value: card.id, label: card.name })),
                            ]}
                            defaultValue={record?.cardId ?? ''}
                        />
                    ) : (
                        <></>
                    )}
                    {record && type === 'FIXED' && installments === 1 ? (
                        <DatePicker
                            name="endsOn"
                            label="Encerrar recorrência em"
                            type="date"
                            defaultValue={record.endsOn || end.toISOString().slice(0, 10)}
                        />
                    ) : (
                        <></>
                    )}
                </Form>
            </fieldset>
            <p className={styles['expense-form__feedback']} role="status">
                {feedback.error}
            </p>
            <FormFeedback message={feedback.success} />
        </div>
    );

    if (onSuccess) return fields;

    return (
        <Card padding="lg">
            <Accordion title="Nova despesa" size="large" hasArrow defaultOpen={monthlyExpenseCount < 5}>
                {fields}
            </Accordion>
        </Card>
    );
}
