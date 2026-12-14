// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InvoiceLineActions } from './invoice-line-actions';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('invoice line actions', () => {
    it('marks an imported card purchase as fixed through the API', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({ ok: true } as Response);
        vi.stubGlobal('fetch', fetchMock);
        render(<InvoiceLineActions expenseId="transaction-a" description="Netflix" fixed={false} />);

        await user.click(screen.getByRole('button', { name: 'Ações de Netflix' }));
        await user.click(screen.getByRole('button', { name: 'Marcar como despesa fixa' }));

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/expenses/transaction-a/fixed',
            expect.objectContaining({ method: 'POST', credentials: 'same-origin' }),
        );
        expect(await screen.findByText('Marcada como fixa.')).toBeTruthy();
    });

    it('takes the fixed mark off a fixed purchase', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({ ok: true } as Response);
        vi.stubGlobal('fetch', fetchMock);
        render(<InvoiceLineActions expenseId="transaction-a" description="Netflix" fixed />);

        await user.click(screen.getByRole('button', { name: 'Ações de Netflix' }));
        expect(screen.queryByRole('button', { name: 'Marcar como despesa fixa' })).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Desmarcar como fixa' }));

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/expenses/transaction-a/fixed',
            expect.objectContaining({ method: 'DELETE', credentials: 'same-origin' }),
        );
        expect(await screen.findByText('Marcada como variável.')).toBeTruthy();
    });
});
