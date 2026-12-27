'use client';

import { useRouter } from 'next/navigation';
import { MonthField } from '@/components/form-field/month-field';
import styles from './month-selector.module.css';
import { isPeriod } from '@/lib/period';

/**
 * The dashboard's month: navigates on change. With `filter`, it is a plain
 * `month` field of the surrounding filter form instead.
 */
export function MonthSelector({ month, filter = false }: { month: string; filter?: boolean }) {
    const router = useRouter();

    if (filter) {
        return <MonthField name="month" defaultValue={month} />;
    }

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
