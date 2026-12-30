'use client';
import { currentDate } from '@/lib/local-date';
import { DatePicker } from '@/components/DatePicker';

import { useRef, useState, type ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { Accordion } from '@erikacarvalho/design-system/Accordion';
import { Input } from '@erikacarvalho/design-system/Input';
import { Select } from '@erikacarvalho/design-system/Select';
import { Form } from '@erikacarvalho/design-system/Form';
import { Card } from '@/components/ecds-v1/compat';
import { createExpenseAction, updateExpenseAction } from '@/app/(app)/expenses/actions';
import { toCents, useFeedback } from '@/components/finance/form-utils';
import { unwrapActionResult } from '@/lib/action-result';
import { usePushLiveItems, useUpdateLiveItems, withPendingActions } from '@/components/live-list';
import { expenseRows, LIVE_LISTS } from '@/components/live-list/keys';
import type { ExpenseTableRow } from '@/components/ExpenseTable';
import { MoneyInput } from '@/components/form-kit/money-input';
import kit from '@/components/form-kit/fields.module.css';
import { validateDescription, validateInstallments } from './validation';
import { formatMonth } from '@/lib/format';
import { addMonthsClamped, utcDate } from '@/lib/period';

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
    defaults,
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
        /** Imported from the card's invoice: card and payment come from it. */
        imported?: boolean;
        /** An expense that repeats: the month the edit applies from (see updateOwnedExpense). */
        from?: { month: string; chargeMonth: string };
    };
    monthlyExpenseCount?: number;
    /** Starting values for a new expense, e.g. paid with the card the page is about. */
    defaults?: { paymentMethod?: string; cardId?: string };
    onSuccess?: () => void;
    onDirty?: () => void;
    cards?: Array<{ id: string; name: string }>;
    categories?: Array<{ id: string; name: string }>;
}) {
    const feedback = useFeedback(record ? 'Alterações salvas.' : 'Despesa registrada com sucesso.');
    const searchParams = useSearchParams();
    const pushRows = usePushLiveItems<ExpenseTableRow>(LIVE_LISTS.expenses);
    const updateRows = useUpdateLiveItems<ExpenseTableRow>(LIVE_LISTS.expenses);
    const [paymentMethod, setPaymentMethod] = useState(record?.paymentMethod ?? defaults?.paymentMethod ?? 'PIX');
    const [type, setType] = useState(record?.type ?? 'VARIABLE');
    const [installments, setInstallments] = useState(record?.installments ?? 1);
    // Same calendar as the list's default month (lib/local-date).
    const today = currentDate();
    const first = record?.firstDueDate || today;
    const end = addMonthsClamped(utcDate(first), 24);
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
                    // An imported purchase keeps its card and payment; the server enforces it too.
                    const paidWith = record?.imported ? 'CREDIT' : String(values.paymentMethod);
                    const payload = {
                        description: String(values.description).trim(),
                        amountInCents: toCents(String(values.amount)),
                        paymentMethod: paidWith,
                        type: String(values.type),
                        installments:
                            !record?.imported && ['PIX', 'CREDIT', 'OTHER'].includes(paidWith)
                                ? Number(values.installments || 1)
                                : 1,
                        ...(values.categoryId ? { categoryId: String(values.categoryId) } : {}),
                        ...(record?.imported && record.cardId
                            ? { cardId: record.cardId }
                            : paidWith === 'CREDIT' && values.cardId
                              ? { cardId: String(values.cardId) }
                              : {}),
                        ...(values.date ? { date: String(values.date) } : {}),
                        ...(record?.from ? { from: record.from } : {}),
                        ...(record
                            ? {
                                  endsOn:
                                      type === 'FIXED' && installments === 1
                                          ? String(values.endsOn || '') || null
                                          : null,
                              }
                            : type === 'FIXED' && installments === 1 && values.endsOn
                              ? { endsOn: String(values.endsOn) }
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
                            updateRows({
                                remove: [expenseRows(record.id)],
                                upsert: withPendingActions<ExpenseTableRow>(rows),
                            });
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
            {record?.from && <p>As alterações valem de {formatMonth(record.from.month)} em diante.</p>}
            <fieldset
                onChange={(event) => {
                    feedback.clear();
                    onDirty?.();
                    if (event.target instanceof HTMLInputElement && event.target.name === 'installments')
                        setInstallments(Number(event.target.value));
                }}
                disabled={feedback.saving}
                className={kit.plain}
            >
                <Form
                    key={revision}
                    customClass={[kit.fields, kit.two].join(' ')}
                    handleSubmit={handleSubmit}
                    buttonText={record ? 'Salvar alterações' : 'Salvar'}
                >
                    <Input
                        name="description"
                        label="Descrição"
                        defaultValue={record?.description ?? ''}
                        isRequired
                        validate={validateDescription}
                        customClass={kit.wide}
                    />
                    <MoneyInput
                        name="amount"
                        // A refund is stored negative; it is edited as its size and keeps its sign.
                        defaultValueInCents={record?.amountInCents.replace(/^-/, '')}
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
                        label="Categoria"
                        options={[
                            { value: '', label: 'Sem categoria' },
                            ...categories.map((category) => ({ value: category.id, label: category.name })),
                        ]}
                        defaultValue={record?.categoryId ?? ''}
                    />
                    {record?.imported ? (
                        <></>
                    ) : (
                        <Select
                            name="paymentMethod"
                            label="Forma de pagamento"
                            options={paymentOptions}
                            defaultValue={record?.paymentMethod ?? defaults?.paymentMethod ?? 'PIX'}
                            isRequired
                            onValueChange={handlePaymentChange}
                        />
                    )}
                    {!record?.imported && ['PIX', 'CREDIT', 'OTHER'].includes(paymentMethod) ? (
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
                    <DatePicker name="date" label="Data" type="date" defaultValue={record?.date || today} />
                    {record?.imported ? (
                        <p className={kit.wide}>
                            Compra importada da fatura do cartão: cartão e forma de pagamento vêm da fatura.
                        </p>
                    ) : (
                        <></>
                    )}
                    {paymentMethod === 'CREDIT' && !record?.imported ? (
                        <Select
                            name="cardId"
                            label="Cartão"
                            options={[
                                { value: '', label: 'Sem cartão associado' },
                                ...cards.map((card) => ({ value: card.id, label: card.name })),
                            ]}
                            defaultValue={record?.cardId ?? defaults?.cardId ?? ''}
                        />
                    ) : (
                        <></>
                    )}
                    {type === 'FIXED' && installments === 1 ? (
                        <DatePicker
                            name="endsOn"
                            label="Encerrar recorrência em"
                            type="date"
                            defaultValue={record ? record.endsOn || end.toISOString().slice(0, 10) : ''}
                        />
                    ) : (
                        <></>
                    )}
                </Form>
            </fieldset>
            <p className={kit.feedback} role="status">
                {feedback.error}
            </p>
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
