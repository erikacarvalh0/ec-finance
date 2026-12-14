'use client';

import {
    createContext,
    Fragment,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';

/*
 * Shows records created, edited or removed on this page right away, without
 * waiting for the server to re-render the list. Actions return plain data, the
 * form turns it into items and records the change here under the list's key.
 *
 * The server stays the source of truth: an added item the server already lists
 * (same id) is not duplicated, and the next server render of the list drops
 * every pending change (it was rendered after the mutation, so it has them).
 */
/**
 * `order`: for lists the server sorts ascending (e.g. by date), the same sort
 * key, so an added item lands where the server would put it. Without it, added
 * items go first (lists sorted newest first).
 */
export type LiveItem = { id: string; order?: string };
export type LiveRow = LiveItem & { node: ReactNode };

/** Pending changes of one list. A removed id also removes its sub-rows (`id:…`, e.g. installments). */
type Changes = { added: readonly LiveItem[]; replaced: Readonly<Record<string, LiveItem>>; removed: readonly string[] };
const NO_CHANGES: Changes = { added: [], replaced: {}, removed: [] };

/** `remove` first, then `upsert`: an upserted item replaces the server's item with its id in place, or is added. */
export type LiveChanges<T extends LiveItem> = { remove?: readonly string[]; upsert?: readonly T[] };

type Store = {
    changes: Readonly<Record<string, Changes>>;
    push: (key: string, items: readonly LiveItem[]) => void;
    update: (key: string, changes: LiveChanges<LiveItem>) => void;
    clear: (key: string) => void;
};

const LiveListContext = createContext<Store | null>(null);

/** Window event fired when items are added to a live list; `detail` is the list's key. */
export const LIVE_LIST_ADD = 'finance:live-list-add';

function announce(key: string) {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(LIVE_LIST_ADD, { detail: key }));
}

/**
 * Calls `onAdd` with the key of every live list that gets new items on this
 * page, from anywhere in the app (e.g. the layout, outside the page's provider).
 */
export function useLiveListAdds(onAdd: (key: string) => void) {
    const latest = useRef(onAdd);
    useEffect(() => {
        latest.current = onAdd;
    });
    useEffect(() => {
        const listener = (event: Event) => latest.current((event as CustomEvent<string>).detail);
        window.addEventListener(LIVE_LIST_ADD, listener);
        return () => window.removeEventListener(LIVE_LIST_ADD, listener);
    }, []);
}

export function LiveListProvider({ children }: { children: ReactNode }) {
    const [changes, setChanges] = useState<Store['changes']>({});
    const push = useCallback((key: string, items: readonly LiveItem[]) => {
        if (!items.length) return;
        announce(key);
        setChanges((current) => {
            const list = current[key] ?? NO_CHANGES;
            const ids = new Set(items.map((item) => item.id));
            return {
                ...current,
                [key]: { ...list, added: [...items, ...list.added.filter((item) => !ids.has(item.id))] },
            };
        });
    }, []);
    const update = useCallback((key: string, { remove = [], upsert = [] }: LiveChanges<LiveItem>) => {
        if (!remove.length && !upsert.length) return;
        setChanges((current) => {
            const list = current[key] ?? NO_CHANGES;
            const upserted = new Set(upsert.map((item) => item.id));
            const gone = (id: string) => remove.some((removed) => id === removed || id.startsWith(removed + ':'));
            const replaced = Object.fromEntries(
                Object.entries(list.replaced).filter(([id]) => !gone(id) && !upserted.has(id)),
            );
            for (const item of upsert) replaced[item.id] = item;
            return {
                ...current,
                [key]: {
                    added: list.added.filter((item) => !gone(item.id) && !upserted.has(item.id)),
                    replaced,
                    removed: [...list.removed, ...remove],
                },
            };
        });
    }, []);
    const clear = useCallback((key: string) => {
        setChanges((current) => {
            if (!current[key]) return current;
            const next = { ...current };
            delete next[key];
            return next;
        });
    }, []);
    const value = useMemo(() => ({ changes, push, update, clear }), [changes, push, update, clear]);
    return <LiveListContext.Provider value={value}>{children}</LiveListContext.Provider>;
}

/** Returns a function that adds items to the list registered under `key`. */
export function usePushLiveItems<T extends LiveItem>(key: string) {
    const store = useContext(LiveListContext);
    return useCallback((items: readonly T[]) => store?.push(key, items), [store, key]);
}

/** Returns a function that replaces or removes items of the list registered under `key` (edits, archive, delete). */
export function useUpdateLiveItems<T extends LiveItem>(key: string) {
    const store = useContext(LiveListContext);
    return useCallback((changes: LiveChanges<T>) => store?.update(key, changes), [store, key]);
}

/** True while `key` has items the server has not rendered yet. */
export function useHasLiveItems(key: string) {
    const list = useContext(LiveListContext)?.changes[key];
    return !!list && (list.added.length > 0 || Object.keys(list.replaced).length > 0);
}

/**
 * The server's items with the changes made on this page. `serverItems` must be
 * the array received from the server (its identity changes only on a new
 * server render, which is what clears the pending changes).
 */
export function useLiveItems<T extends LiveItem>(key: string, serverItems: readonly T[]): readonly T[] {
    const store = useContext(LiveListContext);
    const list = store?.changes[key] as Changes | undefined;
    const rendered = useRef(serverItems);

    useEffect(() => {
        if (rendered.current === serverItems) return;
        rendered.current = serverItems;
        store?.clear(key);
    }, [serverItems, store, key]);

    return useMemo(() => {
        if (!list) return serverItems;
        const replaced = list.replaced as Readonly<Record<string, T>>;
        const gone = (id: string) => list.removed.some((removed) => id === removed || id.startsWith(removed + ':'));
        const current = serverItems.flatMap((item) =>
            replaced[item.id] ? [replaced[item.id]] : gone(item.id) ? [] : [item],
        );
        const ids = new Set(current.map((item) => item.id));
        const added = [...(list.added as readonly T[]), ...Object.values(replaced)].filter((item) => !ids.has(item.id));
        if (!added.length) return current;
        if (!added.every((item) => item.order !== undefined)) return [...added, ...current];
        // Stable merge: an added item goes after server items with the same key.
        const merged = [...current];
        for (const item of added) {
            const at = merged.findIndex((other) => other.order !== undefined && other.order > item.order!);
            merged.splice(at === -1 ? merged.length : at, 0, item);
        }
        return merged;
    }, [list, serverItems]);
}

/** Renders server-built rows (e.g. `<tr>`s) plus the ones added on this page. */
export function LiveRows({ liveKey, rows }: { liveKey: string; rows: readonly LiveRow[] }) {
    return (
        <>
            {useLiveItems(liveKey, rows).map((row) => (
                <Fragment key={row.id}>{row.node}</Fragment>
            ))}
        </>
    );
}

/** Renders `children` when the server says so or once something was added (e.g. a list that is hidden while empty). */
export function LiveListGate({
    liveKey,
    visible,
    children,
}: {
    liveKey: string;
    visible: boolean;
    children: ReactNode;
}) {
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
    return (
        <span title="As ações ficam disponíveis em instantes." aria-label="Ações disponíveis em instantes">
            ⋯
        </span>
    );
}

/** A table row as a create or update action returns it: plain data, without the actions cell. */
export type RowData<T extends { actions: unknown }> = Omit<T, 'actions'>;

/** Gives rows returned by an action the pending actions cell. */
export function withPendingActions<T extends { actions: ReactNode }>(rows: readonly RowData<T>[]): T[] {
    return rows.map((row) => ({ ...row, actions: <PendingRowActions /> }) as T);
}
