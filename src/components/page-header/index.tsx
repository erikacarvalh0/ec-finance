import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './index.module.css';

/**
 * The top of every page: title and description on the left, the page's main
 * action(s) on the right. Stacks on small screens.
 */
export function PageHeader({
    title,
    description,
    actions,
    back,
    children,
}: {
    title: ReactNode;
    description?: ReactNode;
    actions?: ReactNode;
    /** A link back to the parent page, shown above the title. */
    back?: { href: string; label: string };
    /** Extra content under the title, e.g. a greeting. */
    children?: ReactNode;
}) {
    return (
        <header className={styles.header}>
            <div className={styles.text}>
                {back && (
                    <Link className={styles.back} href={back.href}>
                        ← {back.label}
                    </Link>
                )}
                <h1>{title}</h1>
                {description && <p>{description}</p>}
                {children}
            </div>
            {actions && <div className={styles.actions}>{actions}</div>}
        </header>
    );
}
