// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const signOut = vi.hoisted(() => vi.fn());
vi.mock('next-auth/react', () => ({ signOut }));

import { SignOutEverywhere } from './sign-out-everywhere';

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    signOut.mockReset();
});

const press = () => fireEvent.click(screen.getByRole('button', { name: 'Sair de todos os aparelhos' }));

describe('SignOutEverywhere', () => {
    it('ends every session, then signs out here', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
        vi.stubGlobal('fetch', fetchMock);
        render(<SignOutEverywhere />);
        press();
        await waitFor(() => expect(signOut).toHaveBeenCalledWith({ redirectTo: '/sign-in' }));
        expect(fetchMock).toHaveBeenCalledWith('/api/account/sessions', expect.objectContaining({ method: 'DELETE' }));
    });

    it('stays signed in and says so when it fails', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 500 })));
        render(<SignOutEverywhere />);
        press();
        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Não foi possível sair'));
        expect(signOut).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Sair de todos os aparelhos' }).hasAttribute('disabled')).toBe(false);
    });
});
