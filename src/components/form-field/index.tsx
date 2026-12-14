import type { ReactNode } from 'react';
import styles from './index.module.css';

const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(' ');

/**
 * A native control (input, select, textarea) with the app's field look:
 * uppercase label above, bottom line below. ECDS Select/Input bring their
 * own label and are not wrapped in it.
 */
export function FormField({
    label,
    hint,
    error,
    wide = false,
    className,
    children,
}: {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    /** Spans two columns in a FilterBar (e.g. a search box). */
    wide?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <label className={cx(styles.field, wide && styles.wide, className)}>
            <span className={styles.label}>{label}</span>
            {children}
            {hint && <small className={styles.hint}>{hint}</small>}
            {error && (
                <small className={styles.error} role="alert">
                    {error}
                </small>
            )}
        </label>
    );
}

export { FilterBar, useFilterChange } from './filter-bar';

export { styles as formFieldStyles };
