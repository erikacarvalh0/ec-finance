// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EndRecurrenceForm } from './end-recurrence-form';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    refresh.mockClear();
});

describe('EndRecurrenceForm', () => {
    it('encodes the id and refreshes the page after ending the recurrence', async () => {
        const user = userEvent.setup();
        const fetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetch);
        render(<EndRecurrenceForm kind="expense" id="a/b" currentDate="2026-12-31" />);

        await user.click(screen.getByRole('button', { name: 'Encerrar' }));

        expect(await screen.findByText('Recorrência encerrada.')).toBeTruthy();
        expect(fetch).toHaveBeenCalledWith(
            '/api/recurrences/expense/a%2Fb/end',
            expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ endsOn: '2026-12-31' }) }),
        );
        expect(refresh).toHaveBeenCalled();
    });

    it('shows the API error and does not refresh', async () => {
        const user = userEvent.setup();
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Data inválida.' }) }),
        );
        render(<EndRecurrenceForm kind="income" id="r1" currentDate="2026-12-31" />);
        await user.click(screen.getByRole('button', { name: 'Encerrar' }));
        expect(await screen.findByText('Data inválida.')).toBeTruthy();
        expect(refresh).not.toHaveBeenCalled();
    });
});
