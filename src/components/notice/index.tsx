import type { ReactNode } from 'react';
import styles from './index.module.css';

/**
 * A line across the top of a page or section: a warning (e.g. an area still in
 * development) or, with tone "info", an explanation of how the page works.
 */
export function Notice({ children, tone = 'warning' }: { children: ReactNode; tone?: 'warning' | 'info' }) {
    return (
        <aside className={[styles.notice, tone === 'info' && styles.info].filter(Boolean).join(' ')} role="note">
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
                {tone === 'info' ? (
                    <>
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 11v5M12 8h.01" strokeLinecap="round" />
                    </>
                ) : (
                    <>
                        <path d="M12 3 2 20h20L12 3Z" strokeLinejoin="round" />
                        <path d="M12 10v4M12 17h.01" strokeLinecap="round" />
                    </>
                )}
            </svg>
            <div>{children}</div>
        </aside>
    );
}
