'use client';

import { Select as EcdsSelect } from '@erikacarvalho/design-system/Select';
import { useFilterChange } from '@/components/form-field/filter-bar';

export type SelectOption = { value: string; label: string };

type Props = {
    name: string;
    options: readonly SelectOption[];
    /** Floating label rendered by ECDS; do not wrap the field in another <label>. */
    label?: string;
    defaultValue?: string;
    /** Controlled value; pair with onValueChange. */
    value?: string;
    onValueChange?: (value: string) => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    id?: string;
    'aria-label'?: string;
    className?: string;
};

/**
 * Project-wide select field backed by the ECDS Select.
 * Forms receive the option `value` (never the visible label) through FormData.
 */
export function Select({
    name,
    options,
    label,
    defaultValue,
    value,
    onValueChange,
    required = false,
    disabled = false,
    placeholder,
    id,
    'aria-label': ariaLabel,
    className,
}: Props) {
    const filterChanged = useFilterChange();
    return (
        <EcdsSelect
            name={name}
            label={label}
            options={[...options]}
            defaultValue={defaultValue}
            value={value}
            onValueChange={
                filterChanged
                    ? (next: string) => {
                          onValueChange?.(next);
                          filterChanged();
                      }
                    : onValueChange
            }
            isRequired={required}
            isDisabled={disabled}
            placeholder={placeholder}
            id={id}
            ariaLabel={ariaLabel}
            customClass={['finance-ds-select', className].filter(Boolean).join(' ')}
        />
    );
}
