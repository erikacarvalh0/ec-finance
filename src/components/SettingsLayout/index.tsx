import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import styles from './index.module.css';

export function SettingsLayout({ children }: { children: ReactNode }) {
    return <AppShell mainClassName={styles.main}>{children}</AppShell>;
}

export function SettingsGrid({ children }: { children: ReactNode }) {
    return <div className={styles.grid}>{children}</div>;
}
