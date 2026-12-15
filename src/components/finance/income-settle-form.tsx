'use client';

import { useRef, useState, type ComponentProps } from 'react';
import { Form } from '@erikacarvalho/react/Form';
import { Select } from '@erikacarvalho/react/Select';
import { FormFeedback } from '@/components/FormFeedback';
import { MoneyInput } from '@/components/form-kit/money-input';
import kit from '@/components/form-kit/fields.module.css';
import { formatMonth } from '@/lib/format';
import { currentMonth } from '@/lib/local-date';
import { sendJson } from '@/lib/send-json';
import { incomeOccursIn } from '@/modules/income/recurrence';
import { toCents, useFeedback } from './form-utils';
import type { IncomeRecord } from './income-form';

const STATUS_OPTIONS = [
    { value: 'SETTLED', label: 'Recebida' },
    { value: 'CANCELED', label: 'Não recebida' },
    { value: 'PENDING', label: 'Ainda não recebida' },
];

const monthStart = (month: string) => new Date(month + '-01T00:00:00Z');
const shift = (month: string, offset: number) => {
    const date = monthStart(month);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date.toISOString().slice(0, 7);
};

/**
 * The months an income can be settled in: those it occurs in, from a year ago
 * to next month (a salary repeats; an eventual income has its own month only).
 */
export function settleMonths(record: Pick<IncomeRecord, 'type' | 'date' | 'endsOn'>, today = currentMonth()) {
    const income = {
        type: record.type,
        date: record.date ? new Date(record.date + 'T00:00:00Z') : null,
        createdAt: monthStart(today),
        endsOn: record.endsOn ? new Date(record.endsOn + 'T00:00:00Z') : null,
    };
    return Array.from({ length: 14 }, (_, index) => shift(today, 1 - index)).filter((month) =>
        incomeOccursIn(income, monthStart(month)),
    );
}

/**
 * Changes what happened to an income in a month. An income counts as received
 * by default; here it can take the amount that actually came in, become "not
 * received" (out of the totals) or "still pending". The month totals use the
 * received amount.
 */
export function IncomeSettleForm({ record, onSuccess }: { record: IncomeRecord; onSuccess?: () => void }) {
    const feedback = useFeedback('Recebimento atualizado.');
    const months = settleMonths(record);
    const today = currentMonth();
    const [status, setStatus] = useState('SETTLED');
    const saving = useRef(false);

    const handleSubmit: NonNullable<ComponentProps<typeof Form>['handleSubmit']> = async (values) => {
        if (saving.current) return;
        saving.current = true;
        const text = (name: string) => String(values[name] ?? '').trim();
        try {
            await feedback.save(
                async () => {
                    await sendJson(`/api/forecast/income/${encodeURIComponent(record.id)}`, {
                        method: 'PATCH',
                        body: {
                            month: text('month'),
                            status,
                            ...(status === 'SETTLED' ? { actualAmountInCents: toCents(text('amount')) } : {}),
                        },
                        errorMessage: 'Não foi possível atualizar o recebimento.',
                        preferApiError: false,
                    });
                    onSuccess?.();
                },
                { refresh: true },
            );
        } finally {
            saving.current = false;
        }
    };

    if (!months.length) {
        return <p className="finance-dialog__subtitle">Esta entrada não acontece em nenhum mês recente.</p>;
    }

    return (
        <div aria-busy={feedback.saving}>
            <fieldset onChange={() => feedback.clear()} disabled={feedback.saving} className={kit.plain}>
                <Form customClass={kit.fields} handleSubmit={handleSubmit} buttonText="Salvar">
                    <Select
                        name="month"
                        label="Mês"
                        options={months.map((month) => ({ value: month, label: formatMonth(month) }))}
                        defaultValue={months.includes(today) ? today : months[0]}
                        isRequired
                    />
                    <Select
                        name="status"
                        label="Situação"
                        options={STATUS_OPTIONS}
                        defaultValue="SETTLED"
                        isRequired
                        onValueChange={setStatus}
                    />
                    {status === 'SETTLED' ? (
                        <MoneyInput name="amount" label="Valor recebido" defaultValueInCents={record.amountInCents} />
                    ) : (
                        <></>
                    )}
                    <p className={[kit.hint, kit.wide].join(' ')}>
                        {status === 'SETTLED'
                            ? 'Se o valor que caiu na conta for diferente do cadastrado, informe o valor real: os totais do mês usam ele.'
                            : status === 'CANCELED'
                              ? 'A entrada deixa de contar nos totais deste mês.'
                              : 'A entrada continua contando com o valor cadastrado, marcada como pendente neste mês.'}
                    </p>
                </Form>
            </fieldset>
            <p className={kit.feedback} role="status">
                {feedback.error}
            </p>
            <FormFeedback message={feedback.success} />
        </div>
    );
}
