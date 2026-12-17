// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeleteAccount } from '.';

const auth = vi.hoisted(() => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('next-auth/react', () => auth);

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
    vi.clearAllMocks();
});

describe('delete account', () => {
    it('deletes only after the confirmation word is typed, then signs out', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 } as Response);
        vi.stubGlobal('fetch', fetchMock);
        render(<DeleteAccount signedInRecently />);

        await user.click(screen.getByRole('button', { name: 'Excluir conta' }));
        const confirm = screen.getByRole('button', { name: 'Excluir conta permanentemente' });
        expect((confirm as HTMLButtonElement).disabled).toBe(true);

        await user.type(screen.getByLabelText('Confirmação'), 'excluir');
        expect((confirm as HTMLButtonElement).disabled).toBe(false);
        await user.click(confirm);

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/account',
            expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ confirmation: 'EXCLUIR' }) }),
        );
        expect(auth.signOut).toHaveBeenCalledWith({ redirectTo: '/sign-in' });
    });

    it('stays signed in and says so when the deletion fails', async () => {
        const user = userEvent.setup();
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 } as Response));
        render(<DeleteAccount signedInRecently />);

        await user.click(screen.getByRole('button', { name: 'Excluir conta' }));
        await user.type(screen.getByLabelText('Confirmação'), 'EXCLUIR');
        await user.click(screen.getByRole('button', { name: 'Excluir conta permanentemente' }));

        expect((await screen.findByRole('alert')).textContent).toBe('Não foi possível excluir a conta. Tente de novo.');
        expect(auth.signOut).not.toHaveBeenCalled();
    });

    it('asks for a new sign-in first when the session is old', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        render(<DeleteAccount signedInRecently={false} />);

        await user.click(screen.getByRole('button', { name: 'Excluir conta' }));
        expect(screen.queryByLabelText('Confirmação')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Entrar de novo' }));

        expect(auth.signOut).toHaveBeenCalledWith({ redirect: false });
        expect(auth.signIn).toHaveBeenCalledWith('google', { redirectTo: '/settings' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('asks for it too when the sign-in stops being recent with the dialog open', async () => {
        const user = userEvent.setup();
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 } as Response));
        render(<DeleteAccount signedInRecently />);

        await user.click(screen.getByRole('button', { name: 'Excluir conta' }));
        await user.type(screen.getByLabelText('Confirmação'), 'EXCLUIR');
        await user.click(screen.getByRole('button', { name: 'Excluir conta permanentemente' }));

        expect(await screen.findByRole('button', { name: 'Entrar de novo' })).toBeTruthy();
        expect(auth.signOut).not.toHaveBeenCalled();
    });
});
