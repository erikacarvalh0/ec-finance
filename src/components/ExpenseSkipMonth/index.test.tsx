// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ExpenseSkipMonth } from '.';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it.each([
    [false, 'CANCELED'],
    [true, 'PENDING'],
])('changes only the given month (skipped=%s)', async (skipped, status) => {
    const request = vi.fn().mockResolvedValue(Response.json({}));
    vi.stubGlobal('fetch', request);
    const onSuccess = vi.fn();
    render(<ExpenseSkipMonth id="gym" month="2026-12" skipped={skipped} onSuccess={onSuccess} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(request).toHaveBeenCalledExactlyOnceWith(
        '/api/forecast/expense/gym',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ month: '2026-12', status }) }),
    );
});

it('keeps the dialog open and shows the error when saving fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 500 })));
    const onSuccess = vi.fn();
    render(<ExpenseSkipMonth id="gym" month="2026-12" skipped={false} onSuccess={onSuccess} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Não foi possível atualizar a despesa deste mês.')).toBeTruthy();
    expect(onSuccess).not.toHaveBeenCalled();
});
