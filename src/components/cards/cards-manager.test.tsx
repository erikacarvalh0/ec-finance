// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { LiveListProvider } from '@/components/live-list';
import { CardsManager } from './cards-manager';

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));

beforeAll(() => {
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
    push.mockReset();
});

const nubank = {
    id: 'card-a',
    name: 'Nubank',
    closingDay: 3,
    dueDay: 10,
    creditLimitInCents: '1000000',
    archivedAt: null,
    estimate: null,
};

function renderManager() {
    return render(
        <LiveListProvider>
            <CardsManager cards={[nubank]} month="2026-12" selected={[]}>
                <span />
            </CardsManager>
        </LiveListProvider>,
    );
}

describe('cards manager', () => {
    it('registers a card with days picked from a list and a masked limit', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ card: { ...nubank, id: 'card-b', name: 'Inter' } }),
        });
        vi.stubGlobal('fetch', fetchMock);
        renderManager();

        await user.click(screen.getByRole('button', { name: 'Novo cartão' }));
        const dialog = screen.getByRole('dialog', { name: 'Novo cartão' });
        await user.type(within(dialog).getByLabelText('Nome do cartão'), 'Inter');
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Dia do fechamento' }), '5');
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Dia do vencimento' }), '12');
        await user.type(within(dialog).getByLabelText('Limite informado'), '500000');
        expect((within(dialog).getByLabelText('Limite informado') as HTMLInputElement).value).toBe('R$ 5.000,00');
        await user.click(within(dialog).getByRole('button', { name: 'Cadastrar cartão' }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
            name: 'Inter',
            closingDay: 5,
            dueDay: 12,
            paymentMonth: 'CLOSING',
            creditLimitInCents: '500000',
        });
        await waitFor(() => expect(screen.getByRole('row', { name: /Inter/ })).toBeTruthy());
    });

    it('asks from which invoice new days apply, and says why the server refused', async () => {
        const user = userEvent.setup();
        const message = 'As datas já mudaram depois da fatura de janeiro de 2027. Escolha uma fatura posterior.';
        const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: message }) });
        vi.stubGlobal('fetch', fetchMock);
        renderManager();
        await user.click(screen.getByRole('button', { name: 'Ações de Nubank' }));
        await user.click(screen.getByRole('button', { name: /^Editar/ }));
        const dialog = screen.getByRole('dialog', { name: 'Editar cartão' });
        expect(within(dialog).queryByRole('combobox', { name: /valem a partir da fatura/ })).toBeNull();
        // By default the invoice open today: the card closes on the 3rd.
        const today = new Date();
        const open = new Date(today.getFullYear(), today.getMonth() + (today.getDate() > 3 ? 1 : 0), 1);
        const openInvoice = `${open.getFullYear()}-${String(open.getMonth() + 1).padStart(2, '0')}`;
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Dia do fechamento' }), '26');
        await chooseOption(
            user,
            within(dialog).getByRole('combobox', { name: 'Quando você paga a fatura?' }),
            'No mês do vencimento',
        );
        expect(within(dialog).getByRole('combobox', { name: 'Novas datas valem a partir da fatura de' })).toBeTruthy();
        expect(within(dialog).getByText(/As faturas anteriores continuam/)).toBeTruthy();
        await user.click(within(dialog).getByRole('button', { name: /salvar/i }));
        expect(await within(dialog).findByText(message)).toBeTruthy();
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
            closingDay: 26,
            dueDay: 10,
            paymentMonth: 'DUE',
            effectiveFrom: openInvoice,
        });
    });

    it('filters the invoices by one card from the row menu', async () => {
        const user = userEvent.setup();
        renderManager();
        await user.click(screen.getByRole('button', { name: 'Ações de Nubank' }));
        await user.click(screen.getByRole('button', { name: 'Ver faturas' }));
        expect(push).toHaveBeenCalledWith('/cards?month=2026-12&cardId=card-a');
    });
});
