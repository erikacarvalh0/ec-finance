'use client';

import { useRouter } from 'next/navigation';
import { MonthField } from '@/components/form-field/month-field';
import styles from './month-selector.module.css';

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
                if (/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)) {
                    router.push('/?month=' + value);
                }
            }}
        />
    );
}
