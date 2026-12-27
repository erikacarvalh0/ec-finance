'use client';

import { useEffect, useRef, type ChangeEvent } from 'react';
import { Input } from '@erikacarvalho/design-system/Input';
import { formatReaisInput, maskReaisInput } from '@/lib/money';
import { validateAmount } from '@/components/ExpenseForm/validation';

/** The field text for a masked amount: "R$ 1.500,00", or empty. */
const withCurrency = (masked: string) => (masked ? `R$ ${masked}` : '');

/**
 * Money field with the ECDS Input look. It formats as the person types
 * ("1" → "R$ 0,01", "150000" → "R$ 1.500,00"), so the value is always the
 * masked text that `toCents`/`parseReaisToCents` read back. The currency is in
 * the field, so labels leave out "(R$)".
 */
export function MoneyInput({
    name,
    label = 'Valor',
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
                        : withCurrency(formatReaisInput(defaultValueInCents))
                }
                isRequired={isRequired}
                // The ECDS Input validates the raw keystroke before the mask applies; validate the masked text.
                validate={validate && ((value: string) => validate(maskReaisInput(value)))}
                customClass={customClass}
                handleOnChange={(event: ChangeEvent<HTMLInputElement>, setValue: (value: string) => void) => {
                    const masked = maskReaisInput(event.target.value);
                    setValue(withCurrency(masked));
                    onValueChange?.(masked);
                }}
            />
        </>
    );
}
