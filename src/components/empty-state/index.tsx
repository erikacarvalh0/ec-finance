import type { ReactNode } from 'react';
import styles from './index.module.css';

/**
 * What a list or panel shows when it has nothing to show. The default fills a
 * list's place with a dashed box; `compact` is a muted line for small panels.
 */
export function EmptyState({
    message,
    hint,
    action,
    compact = false,
}: {
    message: ReactNode;
    /** What the user can do about it, e.g. "Use “Nova despesa” para registrar a primeira." */
    hint?: ReactNode;
    action?: ReactNode;
    compact?: boolean;
}) {
    return (
        <div className={compact ? styles.compact : styles.empty}>
            <p className={styles.message}>{message}</p>
            {hint && <p className={styles.hint}>{hint}</p>}
            {action && <div className={styles.action}>{action}</div>}
        </div>
    );
}
