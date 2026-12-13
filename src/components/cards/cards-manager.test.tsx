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
        await user.type(within(dialog).getByLabelText('Limite informado (R$)'), '500000');
        expect((within(dialog).getByLabelText('Limite informado (R$)') as HTMLInputElement).value).toBe('5.000,00');
        await user.click(within(dialog).getByRole('button', { name: 'Cadastrar cartão' }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
            name: 'Inter',
            closingDay: 5,
            dueDay: 12,
            creditLimitInCents: '500000',
        });
        await waitFor(() => expect(screen.getByRole('row', { name: /Inter/ })).toBeTruthy());
    });

    it('says why a card with purchases keeps its billing cycle', async () => {
        const user = userEvent.setup();
        const message = 'O fechamento e o vencimento não podem mudar depois que o cartão tem compras.';
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: message }) }),
        );
        renderManager();
        await user.click(screen.getByRole('button', { name: 'Ações de Nubank' }));
        await user.click(screen.getByRole('button', { name: /^Editar/ }));
        const dialog = screen.getByRole('dialog', { name: 'Editar cartão' });
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Dia do fechamento' }), '26');
        await user.click(within(dialog).getByRole('button', { name: /salvar/i }));
        expect(await within(dialog).findByText(message)).toBeTruthy();
    });

    it('filters the invoices by one card from the row menu', async () => {
        const user = userEvent.setup();
        renderManager();
        await user.click(screen.getByRole('button', { name: 'Ações de Nubank' }));
        await user.click(screen.getByRole('button', { name: 'Ver faturas' }));
        expect(push).toHaveBeenCalledWith('/cards?month=2026-12&cardId=card-a');
    });
});
