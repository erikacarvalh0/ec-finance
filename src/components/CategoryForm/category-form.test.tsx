// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    icon: 'heart',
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
        expect(preview().textContent).toBe('♥Cor: Roxo');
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
        expect(preview().textContent).toBe('♥Cor: Laranja');
        await user.click(screen.getByRole('button', { name: /salvar categoria/i }));
        expect(save).toHaveBeenCalledWith({ name: 'Lazer', color: '#FF7043', icon: 'heart' });
    });

    it('accepts any other color from the native picker', async () => {
        const user = userEvent.setup();
        const save = vi.fn();
        render(<CategoryForm row={row} busy={false} save={save} />);
        fireEvent.change(screen.getByLabelText('Outra cor'), { target: { value: '#123abc' } });
        expect(screen.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
        expect(preview().textContent).toBe('♥Cor: #123ABC');
        await user.click(screen.getByRole('button', { name: /salvar categoria/i }));
        expect(save).toHaveBeenCalledWith(expect.objectContaining({ color: '#123ABC' }));
    });

    it('starts a new category in gray', () => {
        render(<CategoryForm busy={false} save={vi.fn()} />);
        expect(swatch('Cinza').getAttribute('aria-checked')).toBe('true');
        expect(preview().textContent).toBe('…Cor: Cinza');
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
});
