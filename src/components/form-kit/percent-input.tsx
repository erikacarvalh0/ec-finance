'use client';

import { useEffect, useRef, type ChangeEvent } from 'react';
import { Input } from '@erikacarvalho/design-system/Input';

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

/** The field text for a masked number: "12,5%". Nothing is added while there is no digit. */
const withPercent = (masked: string) => (/\d/.test(masked) ? `${masked}%` : masked);

/** The number in a submitted field ("12,5%" → 12.5); undefined when it is empty. */
export function parsePercentInput(text: string) {
    const masked = maskPercentInput(text, true);
    return masked ? Number(masked.replace(',', '.')) : undefined;
}

/**
 * A percentage field with the ECDS Input look. It accepts only numbers and shows
 * the sign after them ("12,5%"), so read the value with `parsePercentInput`.
 */
export function PercentInput({
    name,
    label,
    defaultValue,
    allowNegative = false,
    isRequired = false,
    validate,
    customClass,
}: {
    name: string;
    label: string;
    defaultValue?: number | string | null;
    allowNegative?: boolean;
    isRequired?: boolean;
    /** Checks the number typed; an empty field is left to `isRequired`. */
    validate?: (value: number) => string | undefined;
    customClass?: string;
}) {
    // Marks where the ECDS Input renders (its .input-container is the next sibling).
    const root = useRef<HTMLSpanElement>(null);
    const initial =
        defaultValue === undefined || defaultValue === null || defaultValue === ''
            ? ''
            : withPercent(String(defaultValue).replace('.', ','));
    const shown = useRef(initial);
    useEffect(() => {
        root.current?.nextElementSibling?.querySelector('input')?.setAttribute('inputmode', 'decimal');
    }, []);

    return (
        <>
            <span ref={root} hidden />
            <Input
                name={name}
                label={label}
                defaultValue={initial}
                isRequired={isRequired}
                customClass={customClass}
                // Always set: without it, the ECDS Input marks one-digit numbers as an error.
                validate={(text: string) => {
                    const masked = maskPercentInput(text, allowNegative);
                    if (!masked) return undefined;
                    if (!/\d/.test(masked)) return 'Informe um número.';
                    return validate?.(Number(masked.replace(',', '.')));
                }}
                handleOnChange={(event: ChangeEvent<HTMLInputElement>, setValue: (value: string) => void) => {
                    let text = event.target.value;
                    // Backspace after the sign takes the last digit; the sign alone would only come back.
                    const { inputType } = event.nativeEvent as InputEvent;
                    if (inputType === 'deleteContentBackward' && `${text}%` === shown.current) text = text.slice(0, -1);
                    shown.current = withPercent(maskPercentInput(text, allowNegative));
                    setValue(shown.current);
                }}
            />
        </>
    );
}
