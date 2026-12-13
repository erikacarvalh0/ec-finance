// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider } from '@/components/live-list';
import { BudgetLimitDialog, BulkBudgetDialog, NewCategoryDialog, type BudgetRow } from './budget-dialogs';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const food: BudgetRow = { id: 'category-a', name: 'Alimentação', spent: '0', limit: null, simulated: null };

describe('budget dialogs', () => {
    it('creates a category with a name supplied by the user', async () => {
        const mockFetch = vi
            .fn()
            .mockResolvedValue({ ok: true, json: async () => ({ category: { id: 'category-new', name: 'Mercado' } }) });
        vi.stubGlobal('fetch', mockFetch);
        const onSaved = vi.fn();
        const user = userEvent.setup();

        render(
            <LiveListProvider>
                <NewCategoryDialog onClose={vi.fn()} onSaved={onSaved} />
            </LiveListProvider>,
        );
        const dialog = screen.getByRole('dialog', { name: 'Nova categoria' });
        await user.type(within(dialog).getByLabelText('Nome da categoria'), 'Mercado');
        await user.click(within(dialog).getByRole('button', { name: 'Criar categoria' }));

        await waitFor(() => expect(onSaved).toHaveBeenCalledWith('Categoria criada.'));
        expect(mockFetch).toHaveBeenCalledWith(
            '/api/categories',
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'Mercado' }) }),
        );
    });

    it('saves a masked limit for the month as integer cents', async () => {
        const mockFetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', mockFetch);
        const onClose = vi.fn();
        const user = userEvent.setup();

        render(<BudgetLimitDialog row={food} period="2026-11" onClose={onClose} onSaved={vi.fn()} />);
        const dialog = screen.getByRole('dialog', { name: 'Definir limite' });
        expect(within(dialog).getByText('Quanto você quer gastar em Alimentação em novembro de 2026.')).toBeTruthy();
        await user.type(within(dialog).getByLabelText('Limite mensal'), '75050');
        expect((within(dialog).getByLabelText('Limite mensal') as HTMLInputElement).value).toBe('R$ 750,50');
        await user.click(within(dialog).getByRole('button', { name: 'Salvar limite' }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockFetch).toHaveBeenCalledWith(
            '/api/budgets',
            expect.objectContaining({
                method: 'PUT',
                body: JSON.stringify({ categoryId: 'category-a', period: '2026-11', limitInCents: '75050' }),
            }),
        );
    });

    it('saves only the limits filled in when defining the whole budget', async () => {
        const mockFetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', mockFetch);
        const user = userEvent.setup();
        const rows: BudgetRow[] = [food, { ...food, id: 'category-b', name: 'Transporte' }];

        render(<BulkBudgetDialog rows={rows} period="2026-11" onClose={vi.fn()} onSaved={vi.fn()} />);
        const dialog = screen.getByRole('dialog', { name: 'Definir orçamento' });
        await user.type(within(dialog).getByLabelText('Transporte'), '30000');
        await user.click(within(dialog).getByRole('button', { name: 'Salvar orçamento' }));

        await waitFor(() => expect(mockFetch).toHaveBeenCalled());
        expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
            period: '2026-11',
            limits: [{ categoryId: 'category-b', limitInCents: '30000' }],
        });
    });
});
