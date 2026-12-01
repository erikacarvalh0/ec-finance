// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectServerRender, markServerRender, refreshServerData } from './watchdog';

describe('server render watchdog', () => {
    const reload = vi.fn();
    beforeEach(() => {
        vi.useFakeTimers();
        reload.mockClear();
        vi.stubGlobal('location', { reload });
        markServerRender('first');
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('does nothing when a new server render commits in time', () => {
        expectServerRender();
        vi.advanceTimersByTime(2000);
        markServerRender('second');
        vi.advanceTimersByTime(2000);
        expect(reload).not.toHaveBeenCalled();
    });

    it('reloads when the refreshed page never commits', () => {
        const router = { refresh: vi.fn() };
        refreshServerData(router);
        expect(router.refresh).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(3000);
        expect(reload).toHaveBeenCalledTimes(1);
    });
});
