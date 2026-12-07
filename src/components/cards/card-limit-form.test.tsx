// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardLimitForm } from './card-limit-form';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('card limit form', () => {
    it('prefills the current limit and saves it in cents', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        const user = userEvent.setup();

        render(<CardLimitForm cardId="card-a" currentLimit="250000" />);
        const field = screen.getByLabelText('Limite informado do cartão (R$)') as HTMLInputElement;
        expect(field.value).toBe('2500.00');

        await user.clear(field);
        await user.type(field, '3000,5');
        await user.click(screen.getByRole('button', { name: 'Salvar limite' }));

        expect(await screen.findByText('Limite atualizado.')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/cards/card-a/limit',
            expect.objectContaining({
                method: 'PATCH',
                body: JSON.stringify({ creditLimitInCents: '300050' }),
            }),
        );
    });

    it('rejects a zero limit before calling the API', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const user = userEvent.setup();

        render(<CardLimitForm cardId="card-a" currentLimit={null} />);
        await user.type(screen.getByLabelText('Limite informado do cartão (R$)'), '0');
        await user.click(screen.getByRole('button', { name: 'Salvar limite' }));

        expect(await screen.findByText('O limite deve ser maior que zero.')).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
