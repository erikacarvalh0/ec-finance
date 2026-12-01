'use client';

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/*
 * Shows records created on this page right away, without waiting for the
 * server to re-render the list. A create action returns the new item(s), built
 * by the same server code the page uses, and the form pushes them here under
 * the list's key. The list renders them ahead of the server's items.
 *
 * The server stays the source of truth: an item the server already lists (same
 * id) is not duplicated, and the next server render of the list replaces the
 * pending items (it was rendered after the mutation, so it already has them).
 */
/**
 * `order`: for lists the server sorts ascending (e.g. by date), the same sort
 * key, so an added item lands where the server would put it. Without it, added
 * items go first (lists sorted newest first).
 */
export type LiveItem = { id: string; order?: string };
export type LiveRow = LiveItem & { node: ReactNode };

type Store = {
    pending: Readonly<Record<string, readonly LiveItem[]>>;
    push: (key: string, items: readonly LiveItem[]) => void;
    clear: (key: string) => void;
};

const LiveListContext = createContext<Store | null>(null);

export function LiveListProvider({ children }: { children: ReactNode }) {
    const [pending, setPending] = useState<Store['pending']>({});
    const push = useCallback((key: string, items: readonly LiveItem[]) => {
        if (!items.length) return;
        setPending(current => {
            const ids = new Set(items.map(item => item.id));
            return { ...current, [key]: [...items, ...(current[key] ?? []).filter(item => !ids.has(item.id))] };
        });
    }, []);
    const clear = useCallback((key: string) => {
        setPending(current => {
            if (!current[key]) return current;
            const next = { ...current };
            delete next[key];
            return next;
        });
    }, []);
    const value = useMemo(() => ({ pending, push, clear }), [pending, push, clear]);
    return <LiveListContext.Provider value={value}>{children}</LiveListContext.Provider>;
}

/** Returns a function that adds items to the list registered under `key`. */
export function usePushLiveItems<T extends LiveItem>(key: string) {
    const store = useContext(LiveListContext);
    return useCallback((items: readonly T[]) => store?.push(key, items), [store, key]);
}

/** True while `key` has items the server has not rendered yet. */
export function useHasLiveItems(key: string) {
    return (useContext(LiveListContext)?.pending[key]?.length ?? 0) > 0;
}

/**
 * The server's items plus the ones added on this page. `serverItems` must be
 * the array received from the server (its identity changes only on a new
 * server render, which is what clears the pending items).
 */
export function useLiveItems<T extends LiveItem>(key: string, serverItems: readonly T[]): readonly T[] {
    const store = useContext(LiveListContext);
    const pending = store?.pending[key] as readonly T[] | undefined;
    const rendered = useRef(serverItems);

    useEffect(() => {
        if (rendered.current === serverItems) return;
        rendered.current = serverItems;
        store?.clear(key);
    }, [serverItems, store, key]);

    return useMemo(() => {
        if (!pending?.length) return serverItems;
        const ids = new Set(serverItems.map(item => item.id));
        const added = pending.filter(item => !ids.has(item.id));
        if (!added.every(item => item.order !== undefined)) return [...added, ...serverItems];
        // Stable merge: an added item goes after server items with the same key.
        const merged = [...serverItems];
        for (const item of added) {
            const at = merged.findIndex(other => other.order !== undefined && other.order > item.order!);
            merged.splice(at === -1 ? merged.length : at, 0, item);
        }
        return merged;
    }, [pending, serverItems]);
}

/** Renders server-built rows (e.g. `<tr>`s) plus the ones added on this page. */
export function LiveRows({ liveKey, rows }: { liveKey: string; rows: readonly LiveRow[] }) {
    return <>{useLiveItems(liveKey, rows).map(row => <Fragment key={row.id}>{row.node}</Fragment>)}</>;
}

/** Renders `children` when the server says so or once something was added (e.g. a list that is hidden while empty). */
export function LiveListGate({ liveKey, visible, children }: { liveKey: string; visible: boolean; children: ReactNode }) {
    const added = useHasLiveItems(liveKey);
    return visible || added ? <>{children}</> : null;
}

/**
 * Actions cell of a row added on this page, until the server render brings
 * its real actions (or the watchdog reloads the page). Actions return plain
 * data, never components: a component in a Server Action response can hang
 * the same way a refresh does (see components/server-render/watchdog.ts).
 */
export function PendingRowActions() {
    return <span title="As ações ficam disponíveis em instantes." aria-label="Ações disponíveis em instantes">⋯</span>;
}

/** A table row as a create action returns it: plain data, without the actions cell. */
export type RowData<T extends { actions: unknown }> = Omit<T, 'actions'>;

/** Gives rows returned by a create action the pending actions cell. */
export function withPendingActions<T extends { actions: ReactNode }>(rows: readonly RowData<T>[]): T[] {
    return rows.map(row => ({ ...row, actions: <PendingRowActions /> }) as T);
}
