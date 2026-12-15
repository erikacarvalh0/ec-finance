// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CopyPreviousMonthBudgets } from './copy-previous';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const respond = (body: unknown, ok = true) =>
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, json: async () => body }));

function renderButton(props: { categoryCount?: number } = {}) {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    render(<CopyPreviousMonthBudgets targetPeriod="2026-12" onSuccess={onSuccess} onError={onError} {...props} />);
    return { onSuccess, onError };
}

describe('CopyPreviousMonthBudgets', () => {
    it('copies into the target period and summarizes copied, skipped and missing budgets', async () => {
        const user = userEvent.setup();
        respond({ copied: 2, found: 3 });
        const { onSuccess, onError } = renderButton({ categoryCount: 5 });
        await user.click(screen.getByRole('button', { name: 'Copiar limites do mês anterior' }));

        await waitFor(() =>
            expect(onSuccess).toHaveBeenLastCalledWith(
                '2 orçamento(s) copiado(s). 1 ignorado(s). 2 sem origem disponível. Limites já configurados foram preservados.',
            ),
        );
        expect(onError).not.toHaveBeenCalledWith(expect.stringMatching(/.+/));
        expect(fetch).toHaveBeenCalledWith(
            '/api/budgets/copy-previous',
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ targetPeriod: '2026-12' }) }),
        );
    });

    it('leaves out the missing count without a category total', async () => {
        const user = userEvent.setup();
        respond({ copied: 1, found: 1 });
        const { onSuccess } = renderButton();
        await user.click(screen.getByRole('button', { name: 'Copiar limites do mês anterior' }));
        await waitFor(() => expect(onSuccess).toHaveBeenLastCalledWith(expect.stringMatching(/copiado/)));
        expect(onSuccess.mock.lastCall?.[0]).not.toContain('sem origem');
    });

    it('reports its own error message instead of the API one', async () => {
        const user = userEvent.setup();
        respond({ error: 'Invalid budget period' }, false);
        const { onSuccess, onError } = renderButton();
        await user.click(screen.getByRole('button', { name: 'Copiar limites do mês anterior' }));
        await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Não foi possível copiar os orçamentos.'));
        expect(onSuccess).not.toHaveBeenCalledWith(expect.stringMatching(/.+/));
    });
});
