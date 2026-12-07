import type { ReactNode } from 'react';
import styles from './index.module.css';

export function SettingsLayout({ children }: { children: ReactNode }) {
    return (
        <div data-full-bleed className={styles.main}>
            {children}
        </div>
    );
}

export function SettingsGrid({ children }: { children: ReactNode }) {
    return <div className={styles.grid}>{children}</div>;
}
