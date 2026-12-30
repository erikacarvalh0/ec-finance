// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { ExpenseDelete } from '.';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    refresh.mockClear();
});

function Page({ onClose }: { onClose: () => void }) {
    return (
        <LiveListProvider>
            <ul>
                <LiveRows liveKey={LIVE_LISTS.expenses} rows={[{ id: 'expense:e/1:2026-12', node: <li>Feira</li> }]} />
            </ul>
            <ExpenseDelete id="e/1" description="Feira" onClose={onClose} />
        </LiveListProvider>
    );
}

describe('ExpenseDelete', () => {
    it('deletes the expense, removes it from the list right away and closes', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        const fetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetch);
        render(<Page onClose={onClose} />);
        expect(screen.getByRole('listitem').textContent).toBe('Feira');

        await user.click(screen.getByRole('button', { name: 'Excluir permanentemente' }));

        expect(fetch).toHaveBeenCalledWith('/api/expenses/e%2F1', expect.objectContaining({ method: 'DELETE' }));
        expect(screen.queryByRole('listitem')).toBeNull();
        expect(refresh).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('shows why a protected expense cannot be deleted and stays open', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: false,
                json: async () => ({ error: 'Somente despesas arquivadas podem ser excluídas.' }),
            }),
        );
        render(<Page onClose={onClose} />);
        await user.click(screen.getByRole('button', { name: 'Excluir permanentemente' }));

        expect(await screen.findByText('Somente despesas arquivadas podem ser excluídas.')).toBeTruthy();
        expect(screen.getByRole('listitem')).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('cancels without a request', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        render(<Page onClose={onClose} />);
        await user.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(onClose).toHaveBeenCalledOnce();
        expect(fetch).not.toHaveBeenCalled();
    });
});
