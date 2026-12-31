// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ManagedCategory } from '@/modules/categories/management';
import { Input } from '@erikacarvalho/design-system/Input';
import { CategoryForm } from '.';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const row: ManagedCategory = {
    id: 'lazer',
    name: 'Lazer',
    type: 'EXPENSE',
    color: '#9b68e8',
    iconBackground: '#EEE2FC',
    icon: '🎉',
    sortOrder: 0,
};
const swatch = (name: string) => screen.getByRole('radio', { name });
const preview = () => screen.getByText(/^Cor:/);

describe('CategoryForm', () => {
    it('marks the current color and previews the icon with the derived background', () => {
        render(<CategoryForm row={row} busy={false} save={vi.fn()} />);
        expect(screen.getByRole('radiogroup', { name: 'Cor' })).toBeTruthy();
        expect(swatch('Roxo').getAttribute('aria-checked')).toBe('true');
        expect(swatch('Rosa').getAttribute('aria-checked')).toBe('false');
        expect(preview().textContent).toBe('🎉Cor: Roxo');
        const symbol = preview().querySelector('span') as HTMLElement;
        expect(symbol.style.backgroundColor).toBe('rgb(237, 228, 251)');
        expect(screen.queryByLabelText(/fundo do ícone/i)).toBeNull();
    });

    it('saves the picked swatch, without an icon background', async () => {
        const user = userEvent.setup();
        const save = vi.fn();
        render(<CategoryForm row={row} busy={false} save={save} />);
        await user.click(swatch('Laranja'));
        expect(swatch('Laranja').getAttribute('aria-checked')).toBe('true');
        expect(preview().textContent).toBe('🎉Cor: Laranja');
        await user.click(screen.getByRole('button', { name: /salvar categoria/i }));
        expect(save).toHaveBeenCalledWith({ name: 'Lazer', color: '#FF7043', icon: '🎉' });
    });

    it('accepts any other color from the native picker', async () => {
        const user = userEvent.setup();
        const save = vi.fn();
        render(<CategoryForm row={row} busy={false} save={save} />);
        fireEvent.change(screen.getByLabelText('Outra cor'), { target: { value: '#123abc' } });
        const colors = within(screen.getByRole('radiogroup', { name: 'Cor' }));
        expect(colors.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
        expect(preview().textContent).toBe('🎉Cor: #123ABC');
        await user.click(screen.getByRole('button', { name: /salvar categoria/i }));
        expect(save).toHaveBeenCalledWith(expect.objectContaining({ color: '#123ABC' }));
    });

    it('starts a new category in gray', () => {
        render(<CategoryForm busy={false} save={vi.fn()} />);
        expect(swatch('Cinza').getAttribute('aria-checked')).toBe('true');
        expect(preview().textContent).toBe('🏷️Cor: Cinza');
    });

    it('keeps its name label when the profile form on the same page draws the same id suffix', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        render(
            <>
                <Input name="name" label="Nome do perfil" />
                <CategoryForm busy={false} save={vi.fn()} />
            </>,
        );
        const profile = screen.getByLabelText('Nome do perfil');
        const category = screen.getByLabelText('Nome');
        expect(category).not.toBe(profile);
        expect(category.id).not.toBe(profile.id);
    });

    it('searches the emojis in Portuguese and saves the picked one', async () => {
        const user = userEvent.setup();
        const save = vi.fn();
        render(<CategoryForm row={row} busy={false} save={save} />);
        const emojis = () => within(screen.getByRole('radiogroup', { name: 'Emoji' })).getAllByRole('radio');
        expect(screen.getByRole('radio', { name: 'Festa' }).getAttribute('aria-checked')).toBe('true');
        const search = screen.getByRole('searchbox', { name: 'Emoji' });
        await user.type(search, 'cachorro{Enter}');
        expect(save).not.toHaveBeenCalled();
        expect(emojis().map((option) => option.textContent)).toEqual(['🐾', '🐶']);
        await user.click(screen.getByRole('radio', { name: 'Cachorro' }));
        expect(preview().textContent).toBe('🐶Cor: Roxo');
        await user.clear(search);
        await user.type(search, 'xyz');
        expect(screen.getByText('Nenhum emoji encontrado. Continua escolhido: Cachorro.')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: /salvar categoria/i }));
        expect(save).toHaveBeenCalledWith({ name: 'Lazer', color: '#9B68E8', icon: '🐶' });
    });

    it('moves through the emojis with the arrow keys, with one Tab stop', async () => {
        const user = userEvent.setup();
        render(<CategoryForm row={row} busy={false} save={vi.fn()} />);
        await user.click(screen.getByRole('searchbox', { name: 'Emoji' }));
        await user.tab();
        expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Festa' }));
        await user.keyboard('{ArrowRight}');
        expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Bolo' }));
        expect(preview().textContent).toBe('🎂Cor: Roxo');
        await user.tab();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: /salvar categoria/i }));
    });
});
