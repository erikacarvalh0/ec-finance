'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

const subscribe = () => () => {};

/**
 * Renders `children` only in the browser (`fallback` on the server and during
 * hydration). For ECDS fields rendered straight on a page: the ECDS Input
 * builds its id from a module counter, so the server's id never matches the
 * browser's and React reports a hydration mismatch. Dialogs open in the
 * browser only and don't need it.
 */
export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
    const browser = useSyncExternalStore(
        subscribe,
        () => true,
        () => false,
    );
    return <>{browser ? children : fallback}</>;
}
