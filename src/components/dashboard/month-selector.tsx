'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from './month-selector.module.css';

export function MonthSelector({ month, filter = false }: { month: string; filter?: boolean }) {
    const router = useRouter();

    const [selected, setSelected] = useState(month);
    const value = filter ? selected : month;
    const formattedMonth = value
        ? new Intl.DateTimeFormat('pt-BR', {
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
          }).format(new Date(`${value}-01T00:00:00Z`))
        : 'Todos';

    return (
        <label className={styles['month-selector']}>
            <span className={styles['month-selector__label']}>Mês</span>
            <span className={styles['month-selector__value']} aria-hidden="true">
                {formattedMonth}
            </span>
            <span className={styles['month-selector__chevron']} aria-hidden="true" />
            <input
                className={styles['month-selector__input']}
                lang="pt-BR"
                type="month"
                aria-label="Mês"
                name={filter ? 'month' : undefined}
                value={value}
                onChange={(event) => {
                    if (filter) {
                        setSelected(event.target.value);
                        return;
                    }
                    if (/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(event.target.value)) {
                        router.push('/?month=' + event.target.value);
                    }
                }}
            />
        </label>
    );
}
