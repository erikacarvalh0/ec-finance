// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArchiveButton } from './archive-button';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('archive button', () => {
    it('archives an active expense', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        const user = userEvent.setup();

        render(<ArchiveButton kind="expense" id="expense a" archived={false} />);
        await user.click(screen.getByRole('button', { name: 'Arquivar' }));

        expect(fetchMock).toHaveBeenCalledWith('/api/expenses/expense%20a/archive', expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({ archived: true }),
        }));
    });

    it('restores an archived income and shows API errors', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            json: async () => ({ error: 'Entrada não encontrada.' }),
        });
        vi.stubGlobal('fetch', fetchMock);
        const user = userEvent.setup();

        render(<ArchiveButton kind="income" id="income-a" archived />);
        await user.click(screen.getByRole('button', { name: 'Restaurar' }));

        expect(fetchMock).toHaveBeenCalledWith('/api/incomes/income-a/archive', expect.objectContaining({
            body: JSON.stringify({ archived: false }),
        }));
        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Entrada não encontrada.'));
    });
});
