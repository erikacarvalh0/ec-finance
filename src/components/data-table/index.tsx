import type { ReactNode } from 'react';
import styles from './index.module.css';

/**
 * A data table with the app's table look: muted uppercase header, 52px rows,
 * row hover, horizontal scroll on small screens. Pass `<thead>`/`<tbody>`/
 * `<tfoot>` as children. Right-align a numeric cell with `data-align="end"`,
 * or every column after the first with `numbers="after-first"`.
 */
export function DataTable({
    label,
    numbers,
    className,
    children,
}: {
    /** Names the scroll region, so keyboard users can scroll it. */
    label: string;
    numbers?: 'after-first';
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={styles.scroll} role="region" aria-label={label} tabIndex={0}>
            <table
                className={[styles.table, numbers === 'after-first' && styles.numbers, className]
                    .filter(Boolean)
                    .join(' ')}
            >
                {children}
            </table>
        </div>
    );
}
