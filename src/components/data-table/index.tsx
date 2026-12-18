import type { ReactNode } from 'react';
import styles from './index.module.css';

/**
 * A data table with the app's table look: muted uppercase header, 52px rows,
 * row hover, horizontal scroll on small screens. Pass `<thead>`/`<tbody>`/
 * `<tfoot>` as children. Right-align a numeric cell with `data-align="end"`,
 * or every column after the first with `numbers="after-first"`.
 *
 * With `cards`, each row is a card on phones and tablets. Every cell says its
 * place with `data-card`: "select", "title", "actions", "amount", "status",
 * "tags", "start" or "end" (two per line, in order), "wide", "link" or
 * "hidden". `data-label`
 * shows a name above the value.
 */
export function DataTable({
    label,
    numbers,
    cards = false,
    className,
    children,
}: {
    /** Names the scroll region, so keyboard users can scroll it, and the table in it. */
    label: string;
    numbers?: 'after-first';
    cards?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            className={cards ? `${styles.scroll} ${styles.cardsScroll} scroll-cue` : `${styles.scroll} scroll-cue`}
            role="region"
            aria-label={label}
            tabIndex={0}
        >
            <table
                aria-label={label}
                className={[styles.table, numbers === 'after-first' && styles.numbers, cards && styles.cards, className]
                    .filter(Boolean)
                    .join(' ')}
            >
                {children}
            </table>
        </div>
    );
}
