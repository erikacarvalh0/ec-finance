// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ManagedCategory } from '@/modules/categories/management';
import { CategorySettings } from '.';

beforeAll(() => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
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

const category = (id: string, name: string, type: 'EXPENSE' | 'INCOME', sortOrder: number): ManagedCategory => ({
    id,
    name,
    type,
    color: '#929BAA',
    iconBackground: '#EDF0F5',
    icon: 'ellipsis',
    sortOrder,
});
const initial = [
    category('mercado', 'Mercado', 'EXPENSE', 0),
    category('lazer', 'Lazer', 'EXPENSE', 1),
    category('salario', 'Salário', 'INCOME', 0),
];

function respond(body: unknown, ok = true) {
    const fetch = vi.fn().mockResolvedValue({ ok, json: async () => body });
    vi.stubGlobal('fetch', fetch);
    return fetch;
}
const sent = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(fetch.mock.calls.at(-1)![1].body);
const tableNames = () =>
    within(screen.getByRole('table'))
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
            within(row)
                .getAllByRole('cell')[1]
                .textContent?.trim()
                .replace(/^\S+\s/, ''),
        );

describe('CategorySettings', () => {
    it('shows expense categories first and switches to income ones', async () => {
        const user = userEvent.setup();
        render(<CategorySettings initialCategories={initial} />);
        expect(tableNames()).toEqual(['Mercado', 'Lazer']);
        await user.click(screen.getByRole('button', { name: 'Entradas' }));
        expect(tableNames()).toEqual(['Salário']);
    });

    it('reorders by swapping neighbours and shows the saved order', async () => {
        const user = userEvent.setup();
        const fetch = respond({
            categories: [{ ...initial[1], sortOrder: 0 }, { ...initial[0], sortOrder: 1 }, initial[2]],
        });
        render(<CategorySettings initialCategories={initial} />);

        expect((screen.getByRole('button', { name: 'Subir Mercado' }) as HTMLButtonElement).disabled).toBe(true);
        await user.click(screen.getByRole('button', { name: 'Descer Mercado' }));

        expect(sent(fetch)).toEqual({ action: 'reorder', type: 'EXPENSE', ids: ['lazer', 'mercado'] });
        expect(await screen.findByText('Categorias atualizadas.')).toBeTruthy();
        expect(tableNames()).toEqual(['Lazer', 'Mercado']);
    });

    it('creates a category of the selected type from the dialog', async () => {
        const user = userEvent.setup();
        const created = category('bonus', 'Bônus', 'INCOME', 1);
        const fetch = respond({ categories: [...initial, created] });
        render(<CategorySettings initialCategories={initial} />);

        await user.click(screen.getByRole('button', { name: 'Entradas' }));
        await user.click(screen.getByRole('button', { name: 'Nova categoria' }));
        const dialog = screen.getByRole('dialog', { name: 'Nova categoria' });
        await user.type(within(dialog).getByLabelText('Nome'), 'Bônus');
        await user.click(within(dialog).getByRole('button', { name: /salvar categoria/i }));

        expect(sent(fetch)).toEqual({
            action: 'create',
            type: 'INCOME',
            category: { name: 'Bônus', color: '#929BAA', iconBackground: '#EDF0F5', icon: 'ellipsis' },
        });
        expect(await screen.findByText('Categorias atualizadas.')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(tableNames()).toEqual(['Salário', 'Bônus']);
    });

    it('edits a category by id', async () => {
        const user = userEvent.setup();
        const fetch = respond({ categories: [{ ...initial[0], name: 'Supermercado' }, ...initial.slice(1)] });
        render(<CategorySettings initialCategories={initial} />);

        await user.click(screen.getByRole('button', { name: 'Editar Mercado' }));
        const dialog = screen.getByRole('dialog', { name: 'Editar categoria' });
        const name = within(dialog).getByLabelText('Nome');
        await user.clear(name);
        await user.type(name, 'Supermercado');
        await user.click(within(dialog).getByRole('button', { name: /salvar categoria/i }));

        expect(sent(fetch)).toMatchObject({ action: 'edit', id: 'mercado', category: { name: 'Supermercado' } });
        expect(await screen.findByText('Categorias atualizadas.')).toBeTruthy();
        expect(tableNames()).toEqual(['Supermercado', 'Lazer']);
    });

    it('keeps the delete dialog open with the reason when a category is in use', async () => {
        const user = userEvent.setup();
        const fetch = respond({ error: 'Categoria em uso.' }, false);
        render(<CategorySettings initialCategories={initial} />);

        await user.click(screen.getByRole('button', { name: 'Excluir Lazer' }));
        const dialog = screen.getByRole('dialog', { name: 'Excluir categoria' });
        expect(dialog.textContent).toContain('Excluir Lazer?');
        await user.click(within(dialog).getByRole('button', { name: /^excluir$/i }));

        expect(sent(fetch)).toEqual({ action: 'delete', id: 'lazer' });
        expect(await within(dialog).findByText('Categoria em uso.')).toBeTruthy();
        expect(tableNames()).toEqual(['Mercado', 'Lazer']);
    });
});
