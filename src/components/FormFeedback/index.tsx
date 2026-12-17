'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { confirmations, confirmSaved } from './store';
import styles from './index.module.css';

export { confirmSaved } from './store';

const VISIBLE_FOR_MS = 4000;

export function useFormConfirmation() {
    const [message, setMessage] = useState('');
    return { message, confirm: setMessage, clear: () => setMessage('') };
}

/**
 * Sends a form's success message to the floating confirmation. If the component
 * that renders it goes away on success (a dialog that closes), call
 * `confirmSaved` instead.
 */
export function FormFeedback({ message }: { message: string }) {
    useEffect(() => confirmSaved(message), [message]);
    return null;
}

/** The floating confirmation; rendered once, in the app's layout. */
export function Confirmations() {
    const confirmation = useSyncExternalStore(confirmations.subscribe, confirmations.current, () => null);
    const banner = useRef<HTMLDivElement>(null);
    const id = confirmation?.id;

    useEffect(() => {
        if (id === undefined) return;
        // A popover is drawn in the browser's top layer, so it also covers open dialogs.
        banner.current?.showPopover?.();
        const timeout = window.setTimeout(() => confirmations.dismiss(id), VISIBLE_FOR_MS);
        return () => window.clearTimeout(timeout);
    }, [id]);

    return (
        <div role="status" aria-atomic="true">
            {confirmation && (
                <div key={confirmation.id} ref={banner} popover="manual" className={styles.banner}>
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                        focusable="false"
                    >
                        <circle cx="10" cy="10" r="8" />
                        <path d="m6 10 2.5 2.5L14 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>{confirmation.message}</span>
                </div>
            )}
        </div>
    );
}
