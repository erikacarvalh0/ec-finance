'use client';

import { useId, useState } from 'react';
import { Select } from '@/components/ecds-v1/compat';
import { formatMonth } from '@/lib/format';
import { rangeError, type MonthRange, type RangeOption } from '@/lib/month-range';
import styles from './index.module.css';
import { MonthField } from './month-field';

const OPTIONS: { value: RangeOption; label: string }[] = [
    { value: '', label: 'Um mês' },
    { value: 'year', label: 'Este ano' },
    { value: '12m', label: 'Últimos 12 meses' },
    { value: '5y', label: 'Últimos 5 anos' },
    { value: 'custom', label: 'Personalizado' },
];

/** The period as the user reads it: "dezembro de 2026", "Últimos 5 anos", "jun. de 2026 a ago. de 2026". */
export function rangeLabel({ option, from, to }: MonthRange) {
    if (option === '') return formatMonth(from);
    if (option === 'custom') return `${formatMonth(from, 'short')} a ${formatMonth(to, 'short')}`;
    return OPTIONS.find((item) => item.value === option)!.label;
}

/** Whether a filter form can be applied: a custom period must be a valid one (PeriodFilter says why not). */
export function validPeriod(form: HTMLFormElement) {
    const data = new FormData(form);
    return data.get('period') !== 'custom' || !rangeError(data.get('from'), data.get('to'));
}

/** The months to show, as fields of the surrounding FilterBar: `period`, with `month` or `from` and `to`. */
export function PeriodFilter({ range }: { range: MonthRange }) {
    const [option, setOption] = useState<string>(range.option);
    const [from, setFrom] = useState(range.from);
    const [to, setTo] = useState(range.to);
    const errorId = useId();
    const error = option === 'custom' ? rangeError(from, to) : null;
    const field = { required: true, invalid: Boolean(error), describedBy: error ? errorId : undefined };

    return (
        <>
            <Select name="period" label="Período" value={option} onValueChange={setOption} options={OPTIONS} />
            {option === '' && <MonthField name="month" defaultValue={range.option === '' ? range.from : range.to} />}
            {option === 'custom' && (
                <>
                    <MonthField label="De" name="from" value={from} onChange={setFrom} {...field} />
                    <MonthField label="Até" name="to" value={to} onChange={setTo} {...field} />
                    {error && (
                        <p id={errorId} role="alert" className={styles.error}>
                            {error}
                        </p>
                    )}
                </>
            )}
        </>
    );
}
