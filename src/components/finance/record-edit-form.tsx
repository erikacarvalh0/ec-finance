'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { centsToReaisInput, reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import styles from './record-edit-form.module.css';
import { useSearchParams } from 'next/navigation';
import { updateIncomeAction } from '@/app/(app)/incomes/actions';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import { useUpdateLiveItems, withPendingActions } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { unwrapActionResult } from '@/lib/action-result';
import {
    categoryOptions,
    EXPENSE_TYPE_OPTIONS,
    INCOME_TYPE_OPTIONS,
    NO_CATEGORY_OPTION,
    PAYMENT_METHOD_OPTIONS,
} from './select-options';

type ExpenseRecord = {
    kind: 'expense';
    id: string;
    description: string;
    amountInCents: string;
    type: 'FIXED' | 'VARIABLE';
    paymentMethod: string;
    date: string;
    installments: number;
    endsOn: string;
    categoryId?: string;
};

type IncomeRecord = {
    kind: 'income';
    categoryId?: string;
    id: string;
    amountInCents: string;
    type: 'SALARY' | 'RECURRING' | 'OTHER';
    responsible: string;
    description: string;
    date: string;
    endsOn: string;
};

/** Builds the PATCH payload expected by /api/expenses/:id or /api/incomes/:id. */
function buildUpdate(kind: 'expense' | 'income', type: string, values: FormData) {
    const amountInCents = reaisInputToCents(String(values.get('amount')), {
        invalid: 'Informe um valor monetário válido.',
    });

    if (kind === 'expense') {
        return {
            description: String(values.get('description')),
            amountInCents,
            paymentMethod: String(values.get('paymentMethod')),
            type,
            installments: Number(values.get('installments')),
            ...(values.get('categoryId') ? { categoryId: String(values.get('categoryId')) } : {}),
            ...(values.get('date') ? { date: String(values.get('date')) } : {}),
            endsOn:
                type === 'FIXED' && Number(values.get('installments')) === 1
                    ? String(values.get('endsOn')) || null
                    : null,
        };
    }

    return {
        type,
        amountInCents,
        ...(values.has('categoryId') ? { categoryId: String(values.get('categoryId')) || null } : {}),
        ...(values.get('description') ? { description: String(values.get('description')) } : {}),
        ...(values.get('date') ? { date: String(values.get('date')) } : {}),
        ...(type === 'RECURRING'
            ? {
                  ...(values.get('responsible') ? { responsible: String(values.get('responsible')) } : {}),
                  endsOn: String(values.get('endsOn')) || null,
              }
            : {}),
    };
}

export function RecordEditForm({
    record,
    categories = [],
    inline = false,
    onSuccess,
}: {
    record: ExpenseRecord | IncomeRecord;
    categories?: Array<{ id: string; name: string }>;
    inline?: boolean;
    onSuccess?: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const [type, setType] = useState<string>(record.type);
    const submit = useSubmitAction();
    const searchParams = useSearchParams();
    const updateIncomes = useUpdateLiveItems<IncomeHistoryRow>(LIVE_LISTS.incomes);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const route = record.kind === 'expense' ? 'expenses' : 'incomes';

        if (record.kind === 'income') {
            await submit.run(
                async () => {
                    const rows = unwrapActionResult(
                        await updateIncomeAction(
                            record.id,
                            buildUpdate(record.kind, type, values),
                            searchParams?.toString() ?? '',
                        ),
                        'Não foi possível atualizar.',
                    );
                    // Replaces the row right away (or drops it if it left the current filters).
                    if (rows)
                        updateIncomes({ remove: [record.id], upsert: withPendingActions<IncomeHistoryRow>(rows) });
                    setExpanded(false);
                    onSuccess?.();
                    return 'Alterações salvas.';
                },
                { refresh: 'action' },
            );
            return;
        }

        await submit.run(async () => {
            await sendJson(`/api/${route}/${encodeURIComponent(record.id)}`, {
                method: 'PATCH',
                body: buildUpdate(record.kind, type, values),
                errorMessage: 'Não foi possível atualizar.',
            });
            setExpanded(false);
            onSuccess?.();
            return 'Alterações salvas.';
        });
    }

    return (
        <div className={inline ? styles['record-editor'] : 'record-editor'}>
            {!inline && (
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                        submit.clear();
                        setExpanded(!expanded);
                    }}
                >
                    {expanded ? 'Fechar' : 'Editar'}
                </Button>
            )}
            {(inline || expanded) && (
                <form
                    onChange={submit.clear}
                    className={inline ? styles['record-editor__form'] : 'finance-form'}
                    onSubmit={save}
                >
                    <label className={inline ? styles['record-editor__description'] : undefined}>
                        Descrição
                        <Input
                            name="description"
                            defaultValue={record.description}
                            required={record.kind === 'expense' || type === 'RECURRING'}
                        />
                    </label>
                    <label>
                        Valor (R$)
                        <Input
                            name="amount"
                            defaultValue={centsToReaisInput(record.amountInCents)}
                            inputMode="decimal"
                            required
                        />
                    </label>
                    <Select
                        name="type"
                        label="Tipo"
                        options={record.kind === 'expense' ? EXPENSE_TYPE_OPTIONS : INCOME_TYPE_OPTIONS}
                        value={type}
                        onValueChange={setType}
                        required
                    />
                    {record.kind === 'expense' && (
                        <>
                            <Select
                                name="categoryId"
                                label="Categoria (opcional)"
                                options={[NO_CATEGORY_OPTION, ...categoryOptions(categories)]}
                                defaultValue={record.categoryId ?? ''}
                            />
                            <Select
                                name="paymentMethod"
                                label="Forma de pagamento"
                                options={PAYMENT_METHOD_OPTIONS}
                                defaultValue={record.paymentMethod}
                                required
                            />
                            <label>
                                Data
                                <Input type="date" name="date" defaultValue={record.date} />
                            </label>
                            <label>
                                Parcelas
                                <Input
                                    type="number"
                                    name="installments"
                                    min={1}
                                    max={120}
                                    defaultValue={record.installments}
                                    required
                                />
                            </label>
                        </>
                    )}
                    {record.kind === 'income' && type !== 'SALARY' && (
                        <Select
                            name="categoryId"
                            label="Categoria (opcional)"
                            options={[NO_CATEGORY_OPTION, ...categoryOptions(categories)]}
                            defaultValue={record.categoryId ?? ''}
                        />
                    )}
                    {record.kind === 'income' && (
                        <label>
                            Data
                            <Input name="date" type="date" defaultValue={record.date} required={type === 'RECURRING'} />
                        </label>
                    )}
                    {record.kind === 'income' && type === 'RECURRING' && (
                        <label>
                            Responsável
                            <Input name="responsible" defaultValue={record.responsible} />
                        </label>
                    )}
                    {((record.kind === 'expense' && type === 'FIXED') ||
                        (record.kind === 'income' && type === 'RECURRING')) && (
                        <label>
                            Encerrar recorrência em
                            <Input name="endsOn" type="date" defaultValue={record.endsOn} />
                        </label>
                    )}
                    <Button
                        className={inline ? styles['record-editor__submit'] : undefined}
                        type="submit"
                        disabled={submit.pending}
                    >
                        Salvar alterações
                    </Button>
                </form>
            )}
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </div>
    );
}
