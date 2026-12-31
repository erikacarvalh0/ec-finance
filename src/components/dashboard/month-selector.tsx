'use client';

import { useRouter } from 'next/navigation';
import { MonthField } from '@/components/form-field/month-field';
import styles from './month-selector.module.css';
import { isPeriod } from '@/lib/period';

/**
 * The dashboard's month: navigates on change.
 */
export function MonthSelector({ month }: { month: string }) {
    const router = useRouter();

    return (
        <MonthField
            className={styles['month-selector']}
            value={month}
            required
            onChange={(value) => {
                if (isPeriod(value)) {
                    router.push('/?month=' + value);
                }
            }}
        />
    );
}
