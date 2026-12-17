// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileSettings } from '.';
import { render } from '@/test/render';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    refresh.mockClear();
});

const nameInput = () => screen.getByLabelText('Nome') as HTMLInputElement;
const saveButton = () => screen.getByRole('button', { name: /salvar alterações/i });
const cancelButton = () => screen.getByRole('button', { name: /cancelar/i }) as HTMLButtonElement;

describe('ProfileSettings', () => {
    it('shows the Google e-mail read-only', () => {
        render(<ProfileSettings name="Ana" email={null} />);
        const email = screen.getByLabelText('E-mail') as HTMLInputElement;
        expect(email.readOnly).toBe(true);
        expect(email.value).toBe('Não informado');
    });

    it('saves a trimmed new name and confirms', async () => {
        const user = userEvent.setup();
        const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ profile: { name: 'Ana Maria' } }) });
        vi.stubGlobal('fetch', fetch);
        render(<ProfileSettings name="Ana" email="ana@example.com" />);

        await user.clear(nameInput());
        await user.type(nameInput(), '  Ana Maria ');
        await user.click(saveButton());

        expect(await screen.findByText('Perfil atualizado.')).toBeTruthy();
        expect(fetch).toHaveBeenCalledWith(
            '/api/settings/profile',
            expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ name: 'Ana Maria' }) }),
        );
        expect(refresh).toHaveBeenCalled();
        expect(nameInput().value).toBe('Ana Maria');
    });

    it('does not send an unchanged or too-short name', async () => {
        const user = userEvent.setup();
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        render(<ProfileSettings name="Ana" email={null} />);

        await user.click(saveButton());
        await user.clear(nameInput());
        await user.type(nameInput(), 'A');
        await user.click(saveButton());
        expect(fetch).not.toHaveBeenCalled();
    });

    it('cancels back to the saved name', async () => {
        const user = userEvent.setup();
        render(<ProfileSettings name="Ana" email={null} />);
        expect(cancelButton().disabled).toBe(true);

        await user.type(nameInput(), ' Maria');
        expect(cancelButton().disabled).toBe(false);
        await user.click(cancelButton());
        expect(nameInput().value).toBe('Ana');
    });

    it('shows an error when saving fails', async () => {
        const user = userEvent.setup();
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
        render(<ProfileSettings name="Ana" email={null} />);
        await user.type(nameInput(), ' Maria');
        await user.click(saveButton());
        expect(await screen.findByText('Não foi possível salvar o perfil. Tente novamente.')).toBeTruthy();
        expect(refresh).not.toHaveBeenCalled();
    });
});
