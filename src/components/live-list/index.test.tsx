// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import {
    LiveListGate,
    LiveListProvider,
    LiveRows,
    useLiveListAdds,
    usePushLiveItems,
    useUpdateLiveItems,
    type LiveChanges,
    type LiveRow,
} from './index';

afterEach(cleanup);

const store = {
    push: (() => undefined) as (items: readonly LiveRow[]) => void,
    update: (() => undefined) as (changes: LiveChanges<LiveRow>) => void,
};
const push = (items: readonly LiveRow[]) => store.push(items);
const update = (changes: LiveChanges<LiveRow>) => store.update(changes);
function Pusher({ liveKey }: { liveKey: string }) {
    const pushItems = usePushLiveItems<LiveRow>(liveKey);
    const updateItems = useUpdateLiveItems<LiveRow>(liveKey);
    useEffect(() => {
        store.push = pushItems;
        store.update = updateItems;
    }, [pushItems, updateItems]);
    return null;
}
const row = (id: string, text = id): LiveRow => ({ id, node: <li>{text}</li> });
const texts = () => screen.queryAllByRole('listitem').map((item) => item.textContent);

function Page({ server, otherList = [] }: { server: LiveRow[]; otherList?: LiveRow[] }) {
    return (
        <LiveListProvider>
            <Pusher liveKey="things" />
            <ul aria-label="things">
                <LiveRows liveKey="things" rows={server} />
            </ul>
            <ul aria-label="others">
                <LiveRows liveKey="others" rows={otherList} />
            </ul>
        </LiveListProvider>
    );
}

describe('live list', () => {
    it('shows added items ahead of the server items, without a server render', () => {
        render(<Page server={[row('a')]} />);
        act(() => push([row('b')]));
        expect(texts()).toEqual(['b', 'a']);
        act(() => push([row('c')]));
        expect(texts()).toEqual(['c', 'b', 'a']);
    });

    it('keeps lists apart by key', () => {
        render(<Page server={[]} otherList={[row('x')]} />);
        act(() => push([row('b')]));
        expect(screen.getByRole('list', { name: 'others' }).textContent).toBe('x');
    });

    it('does not duplicate an item the server already lists', () => {
        render(<Page server={[row('a')]} />);
        act(() => push([row('a', 'a (local)')]));
        expect(texts()).toEqual(['a']);
    });

    it('lets the next server render replace the pending items', () => {
        const server = [row('a')];
        const { rerender } = render(<Page server={server} />);
        act(() => push([row('b')]));
        // A client re-render keeps the same server props: pending items stay.
        rerender(<Page server={server} />);
        expect(texts()).toEqual(['b', 'a']);
        // A new server render (new array) is authoritative, e.g. 'b' was deleted meanwhile.
        rerender(<Page server={[row('c'), row('a')]} />);
        expect(texts()).toEqual(['c', 'a']);
    });

    it('places an added item by its order key in lists sorted ascending', () => {
        const dated = (id: string, order: string): LiveRow => ({ ...row(id), order });
        render(<Page server={[dated('jan', '2026-01'), dated('mar', '2026-03')]} />);
        act(() => push([dated('feb', '2026-02')]));
        expect(texts()).toEqual(['jan', 'feb', 'mar']);
        act(() => push([dated('apr', '2026-04')]));
        expect(texts()).toEqual(['jan', 'feb', 'mar', 'apr']);
    });

    it('reveals a list that is hidden while empty once something is added', () => {
        render(
            <LiveListProvider>
                <Pusher liveKey="things" />
                <LiveListGate liveKey="things" visible={false}>
                    <p>histórico</p>
                </LiveListGate>
            </LiveListProvider>,
        );
        expect(screen.queryByText('histórico')).toBeNull();
        act(() => push([row('a')]));
        expect(screen.getByText('histórico')).toBeTruthy();
    });

    it('replaces an edited item in place and removes deleted ones with their sub-rows', () => {
        const { rerender } = render(<Page server={[row('a'), row('b:2026-10'), row('b:2026-11'), row('c')]} />);
        act(() => update({ upsert: [row('a', 'a edited')] }));
        expect(texts()).toEqual(['a edited', 'b:2026-10', 'b:2026-11', 'c']);
        act(() => update({ remove: ['b'] }));
        expect(texts()).toEqual(['a edited', 'c']);
        // An edit that adds a row the server does not list yet shows it first.
        act(() => update({ remove: ['c'], upsert: [row('c:2026-12', 'c moved')] }));
        expect(texts()).toEqual(['c moved', 'a edited']);
        // The next server render is authoritative again.
        rerender(<Page server={[row('a', 'a from server')]} />);
        expect(texts()).toEqual(['a from server']);
    });

    it('tells listeners anywhere in the app when items are added, not when they are edited or removed', () => {
        const onAdd = vi.fn();
        function Listener() {
            useLiveListAdds(onAdd);
            return null;
        }
        render(
            <>
                <Listener />
                <Page server={[row('a')]} />
            </>,
        );
        act(() => push([row('b')]));
        expect(onAdd).toHaveBeenCalledWith('things');
        act(() => update({ upsert: [row('a', 'a2')], remove: ['b'] }));
        expect(onAdd).toHaveBeenCalledTimes(1);
    });
});
