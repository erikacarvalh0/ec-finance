// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { BulkCategoryForm } from './bulk-category-form';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    refresh.mockClear();
});

const rows = [
    { id: 'e1', description: 'Feira', categoryId: null },
    { id: 'e2', description: 'Padaria', categoryId: null },
    { id: 'e3', description: 'Cinema', categoryId: 'lazer' },
];
const categories = [
    { id: 'mercado', name: 'Mercado' },
    { id: 'lazer', name: 'Lazer' },
];

const sentBodies = (fetch: ReturnType<typeof vi.fn>) =>
    fetch.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));

describe('BulkCategoryForm', () => {
    it('previews the selection, then applies it and refreshes', async () => {
        const user = userEvent.setup();
        const fetch = vi
            .fn()
            .mockResolvedValueOnce({ ok: true, json: async () => ({ rows: rows.slice(0, 2), categoryId: 'mercado' }) })
            .mockResolvedValueOnce({ ok: true, json: async () => ({ count: 2 }) });
        vi.stubGlobal('fetch', fetch);
        render(<BulkCategoryForm rows={rows} categories={categories} />);

        const previewButton = screen.getByRole('button', { name: 'Visualizar alterações' }) as HTMLButtonElement;
        expect(previewButton.disabled).toBe(true);
        await user.click(screen.getByLabelText('Feira'));
        await user.click(screen.getByLabelText('Padaria'));
        await chooseOption(user, screen.getByRole('combobox', { name: 'Nova categoria' }), 'Mercado');
        await user.click(previewButton);

        expect(await screen.findByText('Alterar 2 despesas para Mercado?')).toBeTruthy();
        expect(refresh).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: 'Confirmar reclassificação' }));
        expect(await screen.findByText('Despesas atualizadas.')).toBeTruthy();
        expect(sentBodies(fetch)).toEqual([
            { ids: ['e1', 'e2'], categoryId: 'mercado', preview: true },
            { ids: ['e1', 'e2'], categoryId: 'mercado', preview: false },
        ]);
        expect(refresh).toHaveBeenCalled();
        expect((screen.getByLabelText('Feira') as HTMLInputElement).checked).toBe(false);
        expect(screen.queryByText(/Alterar 2 despesas/)).toBeNull();
    });

    it('drops a stale preview when the selection changes, and sends null to clear categories', async () => {
        const user = userEvent.setup();
        const fetch = vi
            .fn()
            .mockResolvedValue({ ok: true, json: async () => ({ rows: [rows[2]], categoryId: null }) });
        vi.stubGlobal('fetch', fetch);
        render(<BulkCategoryForm rows={rows} categories={categories} />);

        await user.click(screen.getByLabelText('Cinema'));
        await user.click(screen.getByRole('button', { name: 'Visualizar alterações' }));
        expect(await screen.findByText('Alterar 1 despesas para Sem categoria?')).toBeTruthy();
        expect(sentBodies(fetch)[0]).toEqual({ ids: ['e3'], categoryId: null, preview: true });

        await user.click(screen.getByLabelText('Feira'));
        expect(screen.queryByRole('button', { name: 'Confirmar reclassificação' })).toBeNull();
    });

    it('shows a generic error when the request fails', async () => {
        const user = userEvent.setup();
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Invalid selection' }) }),
        );
        render(<BulkCategoryForm rows={rows} categories={categories} />);
        await user.click(screen.getByLabelText('Feira'));
        await user.click(screen.getByRole('button', { name: 'Visualizar alterações' }));
        expect(await screen.findByText('Não foi possível reclassificar as despesas.')).toBeTruthy();
    });
});
