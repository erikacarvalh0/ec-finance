'use client';

import { createContext, useContext, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import styles from './index.module.css';

const FilterChange = createContext<(() => void) | null>(null);

/**
 * For fields that keep their value in React state (Select, MonthField): tells
 * the surrounding FilterBar a value changed, so it applies the filters. A
 * no-op outside one.
 */
export function useFilterChange() {
    return useContext(FilterChange);
}

/**
 * A row of filter fields that wraps on small screens. Filters apply as soon as
 * a value changes (a text field on blur or Enter), so there is no "Aplicar
 * filtros" button; `actions` is for anything else (e.g. an export).
 */
export function FilterBar({
    actions,
    className,
    children,
    onChange,
    ...props
}: ComponentPropsWithoutRef<'form'> & { actions?: ReactNode }) {
    const form = useRef<HTMLFormElement>(null);
    // After the change has rendered, so the form reads the new value.
    const apply = () => setTimeout(() => form.current?.requestSubmit(), 0);
    return (
        <FilterChange.Provider value={apply}>
            <form
                ref={form}
                className={[styles.filterBar, className].filter(Boolean).join(' ')}
                onChange={(event) => {
                    onChange?.(event);
                    // A native field (the search box) commits on blur or Enter. The ECDS
                    // Select's own text box only filters its list; picking reports through
                    // useFilterChange instead.
                    const target = event.target as HTMLElement;
                    if (target.getAttribute('role') !== 'combobox') apply();
                }}
                {...props}
            >
                {children}
                {actions && <div className={styles.actions}>{actions}</div>}
            </form>
        </FilterChange.Provider>
    );
}
