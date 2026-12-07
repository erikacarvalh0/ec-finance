// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useSubmitAction } from './use-submit-action';

const refresh = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh }),
}));

afterEach(cleanup);

describe('useSubmitAction', () => {
    it('shows the success message and refreshes server data', async () => {
        const { result } = renderHook(() => useSubmitAction());

        await act(() => result.current.run(async () => 'Salvo.'));

        expect(result.current.success).toBe('Salvo.');
        expect(result.current.error).toBe('');
        expect(result.current.pending).toBe(false);
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('keeps the message empty when the action returns nothing', async () => {
        const { result } = renderHook(() => useSubmitAction());

        await act(() => result.current.run(async () => undefined));

        expect(result.current.success).toBe('');
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('shows the thrown error message without refreshing', async () => {
        const { result } = renderHook(() => useSubmitAction());

        await act(() =>
            result.current.run(async () => {
                throw new Error('Informe um valor válido.');
            }),
        );

        expect(result.current.error).toBe('Informe um valor válido.');
        expect(result.current.success).toBe('');
        expect(result.current.pending).toBe(false);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('can skip the refresh', async () => {
        const { result } = renderHook(() => useSubmitAction());

        await act(() => result.current.run(async () => 'Prévia pronta.', { refresh: false }));

        expect(result.current.success).toBe('Prévia pronta.');
        expect(refresh).not.toHaveBeenCalled();
    });

    it('is pending while the action runs and clears the previous message', async () => {
        const { result } = renderHook(() => useSubmitAction());
        await act(() => result.current.run(async () => 'Primeiro.'));

        let finish: () => void = () => undefined;
        let running: Promise<void> = Promise.resolve();
        act(() => {
            running = result.current.run(
                () =>
                    new Promise<void>((resolve) => {
                        finish = resolve;
                    }),
            );
        });

        expect(result.current.pending).toBe(true);
        expect(result.current.success).toBe('');

        await act(async () => {
            finish();
            await running;
        });
        expect(result.current.pending).toBe(false);
    });

    it('clears feedback on demand, e.g. when the form changes', async () => {
        const { result } = renderHook(() => useSubmitAction());
        await act(() => result.current.run(async () => 'Salvo.'));

        act(() => result.current.clear());

        expect(result.current.success).toBe('');
        expect(result.current.error).toBe('');
    });
});
