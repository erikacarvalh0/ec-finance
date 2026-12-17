'use client';

import { useRef, useState, type ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { Form } from '@erikacarvalho/react/Form';
import { Input } from '@erikacarvalho/react/Input';
import { Select } from '@erikacarvalho/react/Select';
import { DatePicker } from '@/components/DatePicker';
import { FormFeedback } from '@/components/FormFeedback';
import { anyText } from '@/components/form-kit/any-text';
import { MoneyInput } from '@/components/form-kit/money-input';
import kit from '@/components/form-kit/fields.module.css';
import { createIncomeAction, updateIncomeAction } from '@/app/(app)/incomes/actions';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import { usePushLiveItems, useUpdateLiveItems, withPendingActions } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { unwrapActionResult } from '@/lib/action-result';
import { currentDate } from '@/lib/local-date';
import { toCents, useFeedback } from './form-utils';
import { INCOME_TYPE_OPTIONS } from './select-options';

export type IncomeRecord = {
    kind: 'income';
    id: string;
    amountInCents: string;
    type: 'RECURRING' | 'OTHER';
    categoryId?: string;
    responsible: string;
    description: string;
    date: string;
    endsOn: string;
};

const TYPE_HINTS: Record<string, string> = {
    RECURRING: 'Se repete todos os meses, como um salário. Use a categoria para dizer o que é.',
    OTHER: 'Acontece uma única vez.',
};

function validateDescription(value: string) {
    if (value.trim().length > 255) return 'Use até 255 caracteres.';
}

/**
 * Income dialog form, for a new income or for editing `record`. Same fields,
 * layout and behavior as the expense form (see ExpenseForm).
 */
export function IncomeForm({
    categories = [],
    record,
    onSuccess,
    onDirty,
}: {
    categories?: Array<{ id: string; name: string }>;
    record?: IncomeRecord;
    onSuccess?: () => void;
    onDirty?: () => void;
}) {
    const feedback = useFeedback(record ? 'Alterações salvas.' : 'Entrada registrada com sucesso.');
    const searchParams = useSearchParams();
    const pushIncomeRows = usePushLiveItems<IncomeHistoryRow>(LIVE_LISTS.incomes);
    const updateIncomes = useUpdateLiveItems<IncomeHistoryRow>(LIVE_LISTS.incomes);
    const [type, setType] = useState<string>(record?.type ?? '');
    const saving = useRef(false);
    const search = searchParams?.toString() ?? '';
    // A recurring income that started before this month: a new amount applies from a date on (e.g. a raise).
    const today = currentDate();
    const repeating = type === 'RECURRING';
    const canChangeFrom =
        repeating && record?.type === type && !!record.date && record.date.slice(0, 7) < today.slice(0, 7);

    const handleSubmit: NonNullable<ComponentProps<typeof Form>['handleSubmit']> = async (values) => {
        if (saving.current) return;
        saving.current = true;
        const text = (name: string) => String(values[name] ?? '').trim();
        try {
            await feedback.save(
                async () => {
                    const amountInCents = toCents(text('amount'));
                    const effectiveFrom =
                        canChangeFrom && amountInCents !== record?.amountInCents ? text('effectiveFrom') : '';
                    if (record) {
                        const rows = unwrapActionResult(
                            await updateIncomeAction(
                                record.id,
                                {
                                    type,
                                    amountInCents,
                                    categoryId: text('categoryId') || null,
                                    ...(text('description') ? { description: text('description') } : {}),
                                    ...(text('date') ? { date: text('date') } : {}),
                                    ...(type === 'RECURRING' && text('responsible')
                                        ? { responsible: text('responsible') }
                                        : {}),
                                    ...(repeating ? { endsOn: text('endsOn') || null } : {}),
                                    ...(effectiveFrom ? { effectiveFrom } : {}),
                                },
                                search,
                            ),
                            'Não foi possível atualizar a entrada.',
                        );
                        // Replaces the row right away (or drops it if it left the current filters).
                        if (rows)
                            updateIncomes({ remove: [record.id], upsert: withPendingActions<IncomeHistoryRow>(rows) });
                    } else {
                        // Shown in the history right away from the action's rows (see live-list).
                        pushIncomeRows(
                            withPendingActions<IncomeHistoryRow>(
                                unwrapActionResult(
                                    await createIncomeAction(
                                        {
                                            type,
                                            categoryId: text('categoryId'),
                                            amountInCents,
                                            description: text('description'),
                                            date: text('date'),
                                            ...(type === 'RECURRING' && text('responsible')
                                                ? { responsible: text('responsible') }
                                                : {}),
                                            ...(repeating && text('endsOn') ? { endsOn: text('endsOn') } : {}),
                                        },
                                        search,
                                    ),
                                    'Não foi possível salvar a entrada.',
                                ),
                            ),
                        );
                    }
                    onSuccess?.();
                },
                { refresh: 'action' },
            );
        } finally {
            saving.current = false;
        }
    };

    // A new income needs a category (a salary goes in "Salário"); when editing it stays optional.
    const categoryRequired = !record;

    return (
        <div aria-busy={feedback.saving}>
            {!record && (
                <p id="income-dialog-description" className={[kit.intro, 'finance-dialog__subtitle'].join(' ')}>
                    Registre uma nova receita no seu controle financeiro.
                </p>
            )}
            <fieldset
                onChange={() => {
                    feedback.clear();
                    onDirty?.();
                }}
                disabled={feedback.saving}
                className={kit.plain}
            >
                <Form
                    customClass={kit.fields}
                    handleSubmit={handleSubmit}
                    buttonText={record ? 'Salvar alterações' : 'Salvar entrada'}
                >
                    <Input
                        name="description"
                        label="Descrição"
                        defaultValue={record?.description ?? ''}
                        isRequired={!record || type === 'RECURRING'}
                        validate={validateDescription}
                        customClass={kit.wide}
                    />
                    <MoneyInput name="amount" defaultValueInCents={record?.amountInCents} />
                    <Select
                        name="type"
                        label="Tipo"
                        options={[...INCOME_TYPE_OPTIONS]}
                        defaultValue={record?.type}
                        placeholder="Selecione"
                        isRequired
                        onValueChange={(value) => {
                            setType(value);
                            onDirty?.();
                        }}
                    />
                    <Select
                        key={categoryRequired ? 'required' : 'optional'}
                        name="categoryId"
                        label="Categoria"
                        options={[
                            ...(categoryRequired ? [] : [{ value: '', label: 'Sem categoria' }]),
                            ...categories.map((category) => ({ value: category.id, label: category.name })),
                        ]}
                        defaultValue={record?.categoryId ?? (categoryRequired ? undefined : '')}
                        placeholder="Selecione"
                        isRequired={categoryRequired}
                    />
                    <DatePicker
                        name="date"
                        label="Data"
                        type="date"
                        required={!record || type === 'RECURRING'}
                        defaultValue={record ? record.date : currentDate()}
                    />
                    {type === 'RECURRING' ? (
                        <Input
                            name="responsible"
                            label="Responsável"
                            defaultValue={record?.responsible ?? ''}
                            validate={anyText}
                        />
                    ) : (
                        <></>
                    )}
                    {repeating ? (
                        <DatePicker
                            name="endsOn"
                            label="Encerrar recorrência em"
                            type="date"
                            defaultValue={record?.endsOn ?? ''}
                        />
                    ) : (
                        <></>
                    )}
                    {canChangeFrom ? (
                        <DatePicker
                            name="effectiveFrom"
                            label="Novo valor vale a partir de"
                            type="date"
                            min={record?.date}
                            defaultValue={today}
                        />
                    ) : (
                        <></>
                    )}
                    {canChangeFrom ? (
                        <p className={[kit.hint, kit.wide].join(' ')}>
                            Ao mudar o valor, os meses antes dessa data continuam com o valor antigo. Para corrigir
                            todos os meses, use a data de início da entrada.
                        </p>
                    ) : (
                        <></>
                    )}
                    {TYPE_HINTS[type] ? <p className={[kit.hint, kit.wide].join(' ')}>{TYPE_HINTS[type]}</p> : <></>}
                </Form>
            </fieldset>
            <p className={kit.feedback} role="status">
                {feedback.error}
            </p>
            <FormFeedback message={feedback.success} />
        </div>
    );
}
