'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { centsToReaisInput, reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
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
            endsOn: type === 'FIXED' && Number(values.get('installments')) === 1
                ? String(values.get('endsOn')) || null
                : null,
        };
    }

    return {
        type,
        amountInCents,
        ...(type === 'RECURRING' ? {
            responsible: String(values.get('responsible')),
            description: String(values.get('description')),
            date: String(values.get('date')),
            endsOn: String(values.get('endsOn')) || null,
        } : {}),
    };
}

export function RecordEditForm({
    record,
    categories = [],
}: {
    record: ExpenseRecord | IncomeRecord;
    categories?: Array<{ id: string; name: string }>;
}) {
    const [expanded, setExpanded] = useState(false);
    const [type, setType] = useState<string>(record.type);
    const submit = useSubmitAction();

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const route = record.kind === 'expense' ? 'expenses' : 'incomes';

        await submit.run(async () => {
            await sendJson(`/api/${route}/${encodeURIComponent(record.id)}`, {
                method: 'PATCH',
                body: buildUpdate(record.kind, type, values),
                errorMessage: 'Não foi possível atualizar.',
            });
            setExpanded(false);
            return 'Alterações salvas.';
        });
    }

    return (
        <div className="record-editor">
            <Button type="button" variant="secondary" size="sm" onClick={() => setExpanded(!expanded)}>
                {expanded ? 'Fechar' : 'Editar'}
            </Button>
            {expanded && (
                <form className="finance-form" onSubmit={save}>
                    {record.kind === 'expense' && (
                        <label>
                            Descrição
                            <Input name="description" defaultValue={record.description} required />
                        </label>
                    )}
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
                    {record.kind === 'income' && type === 'RECURRING' && (
                        <>
                            <label>
                                Responsável
                                <Input name="responsible" defaultValue={record.responsible} required />
                            </label>
                            <label>
                                Descrição
                                <Input name="description" defaultValue={record.description} required />
                            </label>
                            <label>
                                Data inicial
                                <Input name="date" type="date" defaultValue={record.date} required />
                            </label>
                        </>
                    )}
                    {(record.kind === 'expense' && type === 'FIXED'
                        || record.kind === 'income' && type === 'RECURRING') && (
                        <label>
                            Encerrar recorrência em
                            <Input name="endsOn" type="date" defaultValue={record.endsOn} />
                        </label>
                    )}
                    <Button type="submit" disabled={submit.pending}>Salvar alterações</Button>
                </form>
            )}
            <span role="status">{submit.message}</span>
        </div>
    );
}
