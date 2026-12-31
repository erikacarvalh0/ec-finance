'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { confirmSaved } from '@/components/FormFeedback';
import { refreshServerData } from '@/components/server-render/watchdog';
import { sendJson } from '@/lib/send-json';
import styles from './index.module.css';

/** Saves a category picked in a table: `show` runs at once, and `undo` if it cannot be saved. */
export function useCategoryChange(url: string) {
    const router = useRouter();
    const [error, setError] = useState('');

    async function change(body: object, { show, undo }: { show: () => void; undo: () => void }) {
        setError('');
        show();
        try {
            await sendJson(url, { body, errorMessage: '', preferApiError: false });
            confirmSaved('Categoria alterada.');
            refreshServerData(router);
        } catch {
            undo();
            setError('Não foi possível mudar a categoria. Tente de novo.');
        }
    }

    return {
        change,
        error: (
            <p role="alert" className={styles.error}>
                {error}
            </p>
        ),
    };
}
