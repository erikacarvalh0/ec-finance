'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type RunOptions = {
    /** Re-render server components after success (default true). */
    refresh?: boolean;
};

/**
 * Pending + feedback state shared by the app's mutation forms and buttons.
 *
 * `run` clears the previous message, marks the action as pending, and shows
 * either the success message returned by the action or the thrown error's
 * message. Request details and messages stay in each component.
 */
export function useSubmitAction() {
    const router = useRouter();
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');

    async function run(
        action: () => Promise<string | void>,
        { refresh = true }: RunOptions = {},
    ) {
        setPending(true);
        setMessage('');

        try {
            const success = await action();

            if (success) {
                setMessage(success);
            }

            if (refresh) {
                router.refresh();
            }
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setPending(false);
        }
    }

    return { pending, message, run };
}
