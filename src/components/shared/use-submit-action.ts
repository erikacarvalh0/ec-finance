'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type RunOptions = {
    /** Re-render server components after success (default true). */
    refresh?: boolean;
};

/**
 * Pending + feedback state shared by the app's mutation forms and buttons.
 *
 * `run` clears the previous feedback, marks the action as pending, and stores
 * either the success message returned by the action (`success`, shown with
 * `FormFeedback`) or the thrown error's message (`error`). Request details
 * and messages stay in each component.
 */
export function useSubmitAction() {
    const router = useRouter();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    // Guards against double submits that land before `pending` re-renders.
    const running = useRef(false);

    function clear() {
        setError('');
        setSuccess('');
    }

    async function run(
        action: () => Promise<string | void>,
        { refresh = true }: RunOptions = {},
    ) {
        if (running.current) return;
        running.current = true;
        setPending(true);
        clear();

        try {
            const message = await action();

            if (message) {
                setSuccess(message);
            }

            if (refresh) {
                router.refresh();
            }
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'Erro inesperado.');
        } finally {
            running.current = false;
            setPending(false);
        }
    }

    return { pending, error, success, clear, run };
}
