// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider } from '@/components/live-list';
import { InvoicePayments } from './invoice-payments';
import { render } from '@/test/render';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

beforeAll(() => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const payments = [
    { id: 'p1', paidAt: '2026-11-10', amountInCents: '1000', order: '2026-11-10' },
    { id: 'p2', paidAt: '2026-11-25', amountInCents: '2000', order: '2026-11-25' },
];

function renderPayments(balanceInCents = '10000') {
    return render(
        <LiveListProvider>
            <InvoicePayments cardId="card-a" period="2026-11" balanceInCents={balanceInCents} payments={payments} />
        </LiveListProvider>,
    );
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }));
    return screen.getByRole('dialog', { name: 'Registrar pagamento' });
}

const created = {
    ok: true,
    json: async () => ({ payment: { id: 'p3', paidAt: '2026-11-20', amountInCents: '3550' } }),
};

describe('invoice payments', () => {
    it('lists the payments in a table', () => {
        renderPayments();
        const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
        expect(rows.map((row) => row.textContent)).toEqual([
            expect.stringMatching(/10\/11\/2026.*R\$\s10,00/),
            expect.stringMatching(/25\/11\/2026.*R\$\s20,00/),
        ]);
    });

    it('prefills the amount with the open balance', async () => {
        const user = userEvent.setup();
        renderPayments('77640');
        const dialog = await openDialog(user);
        expect((within(dialog).getByLabelText('Valor pago') as HTMLInputElement).value).toBe('R$ 776,40');
    });

    it('hides the register button once the invoice is paid', () => {
        renderPayments('0');
        expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).toBeNull();
    });

    it('submits a payment in integer cents with an idempotency key and shows it in date order', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue(created);
        vi.stubGlobal('fetch', fetchMock);
        vi.stubGlobal('crypto', { randomUUID: () => 'unique-payment-key' });
        renderPayments();
        const dialog = await openDialog(user);
        const amount = within(dialog).getByLabelText('Valor pago');
        await user.clear(amount);
        await user.type(amount, '3550');
        await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }));

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith(
                '/api/cards/card-a/invoices/2026-11/payments',
                expect.objectContaining({ method: 'POST' }),
            ),
        );
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body).toMatchObject({ amountInCents: '3550', idempotencyKey: 'unique-payment-key' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
        expect(rows.map((row) => row.textContent)).toEqual([
            expect.stringContaining('10/11/2026'),
            expect.stringMatching(/20\/11\/2026.*35,50/),
            expect.stringContaining('25/11/2026'),
        ]);
    });

    it('rejects a payment above the open balance before sending it', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        renderPayments();
        const dialog = await openDialog(user);
        const amount = within(dialog).getByLabelText('Valor pago');
        await user.clear(amount);
        await user.type(amount, '10100');
        await user.tab();

        expect(await within(dialog).findByText('Informe até R$ 100,00, o saldo da fatura.')).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('uses the same key to retry after a network failure', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(created);
        vi.stubGlobal('fetch', fetchMock);
        vi.stubGlobal('crypto', { randomUUID: () => `key-${fetchMock.mock.calls.length}` });
        renderPayments();
        const dialog = await openDialog(user);
        await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }));
        await within(dialog).findByText('Network error');
        await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        const [first, second] = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body).idempotencyKey);
        expect(first).toBe(second);
    });

    it('deletes a payment from its row menu after confirming', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        renderPayments();
        await user.click(screen.getByRole('button', { name: 'Ações do pagamento de 10/11/2026' }));
        await user.click(screen.getByRole('button', { name: 'Excluir pagamento' }));

        expect(fetchMock).toHaveBeenCalledWith('/api/cards/card-a/invoices/2026-11/payments/p1', {
            method: 'DELETE',
        });
        await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
        expect(screen.getByText('Pagamento excluído.')).toBeTruthy();
    });
});
