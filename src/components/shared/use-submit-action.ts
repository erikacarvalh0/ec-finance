'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { expectServerRender } from '@/components/server-render/watchdog';
import { confirmSaved } from '@/components/FormFeedback';
import { errorText } from '@/lib/error-text';

type RunOptions = {
    /**
     * Re-render server components after success (default true). Pass
     * 'action' when a Server Action already sent the revalidated page back
     * (it calls revalidatePath), or false when nothing on the page changes.
     * In both refresh cases, the page reloads if the new render never shows
     * up (see components/server-render/watchdog.ts).
     */
    refresh?: boolean | 'action';
};

/**
 * Pending + feedback state shared by the app's mutation forms and buttons.
 *
 * `run` clears the previous feedback, marks the action as pending, and stores
 * either the success message returned by the action (`success`, also shown as
 * the floating confirmation) or the thrown error's message (`error`). Request details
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

    async function run(action: () => Promise<string | void>, { refresh = true }: RunOptions = {}) {
        if (inFlight.current) return;
        inFlight.current = true;
        setRunning(true);
        clear();

        try {
            const message = await action();

            if (message) {
                setSuccess(message);
                // Here, not in the form: the dialog around it may have closed by now.
                confirmSaved(message);
            }

            if (refresh === 'action') {
                expectServerRender();
            } else if (refresh) {
                startRefresh(() => router.refresh());
                expectServerRender();
            }
        } catch (caught) {
            setError(errorText(caught, 'Erro inesperado.'));
        } finally {
            inFlight.current = false;
            setRunning(false);
        }
    }

    // `running`: only the request itself, for what must not be cut short (e.g. closing
    // a dialog mid-import); `pending` also waits for the refreshed page.
    return { pending: running || refreshing, running, error, success, clear, run };
}
