'use client';

import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    type ComponentPropsWithoutRef,
    type ReactNode,
} from 'react';
import { Button } from '@/components/ecds-v1/compat';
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

const reopenKey = (action: unknown) => (typeof action === 'string' ? `filters-open:${action}` : null);

/**
 * A row of filter fields that wraps on small screens. Filters apply as soon as
 * a value changes (a text field on blur or Enter), so there is no "Aplicar
 * filtros" button; `actions` is for anything else (e.g. an export).
 *
 * On phones the fields stay behind a "Filtros" button, with the filters in use
 * (`summary`) beside it. `collapsible={false}` keeps them in sight, for a lone
 * search box.
 */
export function FilterBar({
    actions,
    className,
    children,
    onChange,
    summary = [],
    collapsible = true,
    ...props
}: ComponentPropsWithoutRef<'form'> & {
    actions?: ReactNode;
    /** The filters in use, as the user reads them ("Pendente"); empty ones are left out. */
    summary?: ReadonlyArray<string | false | null | undefined>;
    collapsible?: boolean;
}) {
    const form = useRef<HTMLFormElement>(null);
    const [open, setOpen] = useState(false);
    const inUse = summary.filter(Boolean).join(' · ');
    const { action } = props;
    // A form with an address reloads the page: stay open, and in sight, so a second filter takes no extra steps.
    useEffect(() => {
        const key = reopenKey(action);
        if (!key || !sessionStorage.getItem(key)) return;
        sessionStorage.removeItem(key);
        const frame = requestAnimationFrame(() => {
            setOpen(true);
            form.current?.scrollIntoView({ block: 'start' });
        });
        return () => cancelAnimationFrame(frame);
    }, [action]);
    // After the change has rendered, so the form reads the new value.
    const apply = () =>
        setTimeout(() => {
            const key = reopenKey(action);
            if (key && open) sessionStorage.setItem(key, '1');
            form.current?.requestSubmit();
        }, 0);
    return (
        <FilterChange.Provider value={apply}>
            <form
                ref={form}
                className={[styles.filterBar, collapsible && !open && styles.collapsed, className]
                    .filter(Boolean)
                    .join(' ')}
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
                {collapsible && (
                    <div className={styles.toggle}>
                        <Button
                            type="button"
                            variant="secondary"
                            aria-expanded={open}
                            onClick={() => setOpen((previous) => !previous)}
                        >
                            Filtros
                        </Button>
                        {inUse && <p>{inUse}</p>}
                    </div>
                )}
                {children}
                {actions && <div className={styles.actions}>{actions}</div>}
            </form>
        </FilterChange.Provider>
    );
}
