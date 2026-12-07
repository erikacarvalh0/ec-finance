// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CopyPreviousMonthBudgets } from './copy-previous';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const respond = (body: unknown, ok = true) =>
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, json: async () => body }));

describe('CopyPreviousMonthBudgets', () => {
    it('copies into the target period and summarizes copied, skipped and missing budgets', async () => {
        const user = userEvent.setup();
        respond({ copied: 2, found: 3 });
        render(<CopyPreviousMonthBudgets targetPeriod="2026-12" categoryCount={5} />);
        await user.click(screen.getByRole('button', { name: 'Copiar mês anterior' }));

        expect(
            await screen.findByText(
                '2 orçamento(s) copiado(s). 1 ignorado(s). 2 sem origem disponível. Limites já configurados foram preservados.',
            ),
        ).toBeTruthy();
        expect(fetch).toHaveBeenCalledWith(
            '/api/budgets/copy-previous',
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ targetPeriod: '2026-12' }) }),
        );
    });

    it('leaves out the missing count without a category total', async () => {
        const user = userEvent.setup();
        respond({ copied: 1, found: 1 });
        render(<CopyPreviousMonthBudgets targetPeriod="2026-12" />);
        await user.click(screen.getByRole('button', { name: 'Copiar mês anterior' }));
        const message = await screen.findByText(/orçamento\(s\) copiado/);
        expect(message.textContent).not.toContain('sem origem');
    });

    it('shows its own error message instead of the API one', async () => {
        const user = userEvent.setup();
        respond({ error: 'Invalid budget period' }, false);
        render(<CopyPreviousMonthBudgets targetPeriod="2026-12" />);
        await user.click(screen.getByRole('button', { name: 'Copiar mês anterior' }));
        expect(await screen.findByText('Não foi possível copiar os orçamentos.')).toBeTruthy();
    });
});
