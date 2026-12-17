// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaymentNotice } from './payment-notice';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const url = '/api/cards/card-a/invoices/2026-11/payment-notice';
const show = (status: 'NO_INVOICE' | 'SETTLES' | 'PARTIAL' | 'EXCEEDS') =>
    render(
        <PaymentNotice
            notice={{
                cardId: 'card-a',
                cardName: 'Nubank',
                period: '2026-11',
                closingDay: 26,
                status,
                amountInCents: '50000',
                paidAt: ['2026-11-20'],
                balanceInCents: '30000',
            }}
        />,
    );

describe('PaymentNotice', () => {
    it('offers to import the invoice, record only its total, or dismiss', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        show('NO_INVOICE');
        expect(screen.getByRole('note').textContent).toMatch(
            /fatura de novembro de 2026 do cartão Nubank foi paga: R\$\s500,00 em 20\/11\/2026/,
        );
        await userEvent.click(screen.getByRole('button', { name: 'Registrar só o total' }));
        expect(fetchMock).toHaveBeenLastCalledWith(
            url,
            expect.objectContaining({ method: 'POST', body: '{"registerTotal":true}' }),
        );
        await userEvent.click(screen.getByRole('button', { name: 'Dispensar' }));
        expect(fetchMock).toHaveBeenLastCalledWith(url, expect.objectContaining({ method: 'DELETE' }));
    });

    it('opens the import of that invoice in place', async () => {
        HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
            this.setAttribute('open', '');
        };
        show('NO_INVOICE');
        await userEvent.click(screen.getByRole('button', { name: 'Importar fatura' }));
        expect(screen.getByRole('dialog', { name: 'Importar fatura do Nubank' })).toBeTruthy();
    });

    it('marks the invoice as paid once its purchases are there', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        show('SETTLES');
        await userEvent.click(screen.getByRole('button', { name: 'Marcar como paga' }));
        expect(fetchMock).toHaveBeenCalledWith(url, expect.objectContaining({ body: '{"registerTotal":false}' }));
    });

    it('does not offer to record more than the invoice has left', () => {
        show('EXCEEDS');
        expect(screen.getByText(/podem faltar compras/)).toBeTruthy();
        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
            'Importar fatura',
            'Dispensar',
        ]);
    });
});
