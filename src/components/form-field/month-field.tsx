'use client';

import { useState } from 'react';
import { formatMonth } from '@/lib/format';
import styles from './index.module.css';

/**
 * Month picker with the field look, showing "Dezembro de 2026" instead of the
 * browser's own (often English) month input text. A native month input sits
 * invisibly on top, so the browser's picker, keyboard and form submission
 * still apply. Uncontrolled with `defaultValue`, controlled with `value`.
 */
export function MonthField({
    label = 'Mês',
    name,
    value,
    defaultValue = '',
    onChange,
    emptyLabel = 'Todos',
    required,
    invalid,
    describedBy,
    className,
}: {
    label?: string;
    name?: string;
    value?: string;
    defaultValue?: string;
    onChange?: (value: string) => void;
    /** Shown when no month is selected. */
    emptyLabel?: string;
    required?: boolean;
    invalid?: boolean;
    describedBy?: string;
    className?: string;
}) {
    const [internal, setInternal] = useState(defaultValue);
    const current = value ?? internal;

    return (
        <label className={[styles.field, styles.month, className].filter(Boolean).join(' ')}>
            <span className={styles.label}>{label}</span>
            <span className={styles.monthControl} aria-hidden="true">
                <span className={styles.monthValue}>
                    {/^\d{4}-\d{2}$/.test(current) ? formatMonth(current) : emptyLabel}
                </span>
            </span>
            <input
                className={styles.monthInput}
                type="month"
                lang="pt-BR"
                aria-label={label}
                name={name}
                value={current}
                required={required}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                onChange={(event) => {
                    if (value === undefined) setInternal(event.target.value);
                    onChange?.(event.target.value);
                }}
            />
        </label>
    );
}
