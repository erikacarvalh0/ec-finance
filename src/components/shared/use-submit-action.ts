'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

type RunOptions = {
    /**
     * Re-render server components after success (default true). Pass false
     * when the action already returns fresh data (Server Actions that call
     * revalidatePath) or does not change what the page shows.
     */
    refresh?: boolean;
};

/**
 * Pending + feedback state shared by the app's mutation forms and buttons.
 *
 * `run` clears the previous feedback, marks the action as pending, and stores
 * either the success message returned by the action (`success`, shown with
 * `FormFeedback`) or the thrown error's message (`error`). Request details
 * and messages stay in each component.
 *
 * The refresh runs inside a transition, so `pending` stays true until the
 * refreshed server data is on screen (no window where the form says "saved"
 * but the page still shows old values).
 */
export function useSubmitAction() {
    const router = useRouter();
    const [running, setRunning] = useState(false);
    const [refreshing, startRefresh] = useTransition();
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    // Guards against double submits that land before `pending` re-renders.
    const inFlight = useRef(false);

    function clear() {
        setError('');
        setSuccess('');
    }

    async function run(
        action: () => Promise<string | void>,
        { refresh = true }: RunOptions = {},
    ) {
        if (inFlight.current) return;
        inFlight.current = true;
        setRunning(true);
        clear();

        try {
            const message = await action();

            if (message) {
                setSuccess(message);
            }

            if (refresh) {
                startRefresh(() => router.refresh());
            }
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'Erro inesperado.');
        } finally {
            inFlight.current = false;
            setRunning(false);
        }
    }

    return { pending: running || refreshing, error, success, clear, run };
}
