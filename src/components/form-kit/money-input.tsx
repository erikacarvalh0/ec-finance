'use client';

import { useEffect, useRef, type ChangeEvent } from 'react';
import { Input } from '@erikacarvalho/react/Input';
import { formatReaisInput, maskReaisInput } from '@/lib/money';
import { validateAmount } from '@/components/ExpenseForm/validation';

/**
 * Money field with the ECDS Input look. It formats as the person types
 * ("1" → "0,01", "150000" → "1.500,00"), so the value is always the masked
 * text that `toCents`/`parseReaisToCents` read back.
 */
export function MoneyInput({
    name,
    label = 'Valor (R$)',
    defaultValueInCents,
    isRequired = true,
    validate = isRequired ? validateAmount : undefined,
    customClass,
    onValueChange,
}: {
    name: string;
    label?: string;
    /** Initial amount in cents; empty when omitted. */
    defaultValueInCents?: bigint | string | null;
    isRequired?: boolean;
    validate?: (value: string) => string | undefined;
    customClass?: string;
    onValueChange?: (value: string) => void;
}) {
    // Marks where the ECDS Input renders (its .input-container is the next sibling).
    const root = useRef<HTMLSpanElement>(null);

    // The ECDS Input has no inputMode prop: ask for the numeric keypad on phones.
    useEffect(() => {
        root.current?.nextElementSibling?.querySelector('input')?.setAttribute('inputmode', 'numeric');
    }, []);

    return (
        <>
            <span ref={root} hidden />
            <Input
                name={name}
                label={label}
                defaultValue={
                    defaultValueInCents === undefined || defaultValueInCents === null || defaultValueInCents === ''
                        ? ''
                        : formatReaisInput(defaultValueInCents)
                }
                isRequired={isRequired}
                // The ECDS Input validates the raw keystroke before the mask applies; validate the masked text.
                validate={validate && ((value: string) => validate(maskReaisInput(value)))}
                customClass={customClass}
                handleOnChange={(event: ChangeEvent<HTMLInputElement>, setValue: (value: string) => void) => {
                    const masked = maskReaisInput(event.target.value);
                    setValue(masked);
                    onValueChange?.(masked);
                }}
            />
        </>
    );
}
