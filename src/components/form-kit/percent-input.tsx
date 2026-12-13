'use client';

import { useEffect, useRef, type ChangeEvent } from 'react';
import { Input } from '@erikacarvalho/react/Input';

/** Keeps only a number: digits, one decimal comma (a dot becomes a comma) and, if allowed, a leading minus. */
export function maskPercentInput(value: string, allowNegative = false) {
    const negative = allowNegative && value.trim().startsWith('-');
    const [whole, ...rest] = value
        .replace(/\./g, ',')
        .replace(/[^\d,]/g, '')
        .split(',');
    const decimals = rest.join('');
    return (negative ? '-' : '') + whole + (rest.length ? ',' + decimals : '');
}

/** A percentage field with the ECDS Input look that accepts only numbers ("12,5"). */
export function PercentInput({
    name,
    label,
    defaultValue,
    allowNegative = false,
    isRequired = false,
    customClass,
}: {
    name: string;
    label: string;
    defaultValue?: number | string | null;
    allowNegative?: boolean;
    isRequired?: boolean;
    customClass?: string;
}) {
    // Marks where the ECDS Input renders (its .input-container is the next sibling).
    const root = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        root.current?.nextElementSibling?.querySelector('input')?.setAttribute('inputmode', 'decimal');
    }, []);

    return (
        <>
            <span ref={root} hidden />
            <Input
                name={name}
                label={label}
                defaultValue={
                    defaultValue === undefined || defaultValue === null || defaultValue === ''
                        ? ''
                        : String(defaultValue).replace('.', ',')
                }
                isRequired={isRequired}
                customClass={customClass}
                handleOnChange={(event: ChangeEvent<HTMLInputElement>, setValue: (value: string) => void) =>
                    setValue(maskPercentInput(event.target.value, allowNegative))
                }
            />
        </>
    );
}
