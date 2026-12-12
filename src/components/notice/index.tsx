import type { ReactNode } from 'react';
import styles from './index.module.css';

/** A warning line across the top of a page, e.g. for an area still in development. */
export function Notice({ children }: { children: ReactNode }) {
    return (
        <aside className={styles.notice} role="note">
            <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
                focusable="false"
            >
                <path d="M12 3 2 20h20L12 3Z" strokeLinejoin="round" />
                <path d="M12 10v4M12 17h.01" strokeLinecap="round" />
            </svg>
            <p>{children}</p>
        </aside>
    );
}
