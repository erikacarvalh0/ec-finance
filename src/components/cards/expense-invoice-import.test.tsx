// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider } from '@/components/live-list';
import { ExpenseHeader } from '@/components/ExpenseHeader';
import { NewCardExpense } from './new-card-expense';
import { render } from '@/test/render';
import { withFileReader } from '@/test/import-file';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh }),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/(app)/expenses/actions', () => ({ createExpenseAction: vi.fn(), updateExpenseAction: vi.fn() }));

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
    refresh.mockReset();
});

const ok = (body: unknown) => ({ ok: true, json: async () => body });
const csv = ['date,title,amount', '2026-11-05,Padaria,18.90'].join('\n');

function renderHeader(cards = [{ id: 'card-a', name: 'Nubank', closingDay: 26 }]) {
    return render(
        <LiveListProvider>
            <ExpenseHeader categories={[]} cards={cards} month="2026-11" />
        </LiveListProvider>,
    );
}

describe('Nova despesa: importar fatura', () => {
    it('hides the expense fields and imports the invoice into the chosen card', async () => {
        const user = userEvent.setup();
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                ok({
                    toImport: [{ providerTransactionId: 'nubank:2026-11-05:1890:padaria' }],
                    duplicates: [],
                    conflicts: [],
                }),
            )
            .mockResolvedValueOnce(ok({ importedCount: 1, duplicateCount: 0 }));
        vi.stubGlobal('fetch', withFileReader(fetchMock));
        renderHeader();

        await user.click(screen.getByRole('button', { name: 'Nova despesa' }));
        const dialog = screen.getByRole('dialog', { name: 'Nova despesa' });
        expect(within(dialog).getByLabelText('Descrição')).toBeTruthy();

        await user.click(within(dialog).getByRole('switch', { name: 'Importar fatura' }));
        expect(within(dialog).queryByLabelText('Descrição')).toBeNull();
        expect(within(dialog).getByText(/Este cartão fecha no dia 26/)).toBeTruthy();

        await user.upload(
            within(dialog).getByLabelText('Arquivo da fatura (PDF, XLSX, CSV ou OFX)'),
            new File([csv], 'nubank.csv', { type: 'text/csv' }),
        );
        const preview = JSON.parse((await waitFor(() => fetchMock.mock.calls[0]))[1].body);
        expect(preview.cardId).toBe('card-a');

        const button = await within(dialog).findByRole('button', { name: /^Importar \d+ lançamento/ });
        await user.click(button);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByText('1 lançamento importado.')).toBeTruthy();
        expect(refresh).toHaveBeenCalled();
    });

    it('starts on the month of the filter and keeps it when the card changes', async () => {
        const user = userEvent.setup();
        renderHeader([
            { id: 'card-a', name: 'Nubank', closingDay: 26 },
            { id: 'card-b', name: 'Inter', closingDay: 5 },
        ]);
        await user.click(screen.getByRole('button', { name: 'Nova despesa' }));
        const dialog = screen.getByRole('dialog', { name: 'Nova despesa' });
        await user.click(within(dialog).getByRole('switch', { name: 'Importar fatura' }));
        expect(within(dialog).getByText(/^novembro de 2026$/i)).toBeTruthy();
        await user.click(within(dialog).getByRole('combobox', { name: 'Cartão' }));
        await user.click(screen.getByRole('option', { name: 'Inter' }));
        expect(within(dialog).getByText(/Este cartão fecha no dia 5/)).toBeTruthy();
        expect(within(dialog).getByText(/^novembro de 2026$/i)).toBeTruthy();
    });

    it('switches back to the expense form', async () => {
        const user = userEvent.setup();
        renderHeader();
        await user.click(screen.getByRole('button', { name: 'Nova despesa' }));
        const dialog = screen.getByRole('dialog', { name: 'Nova despesa' });
        const toggle = within(dialog).getByRole('switch', { name: 'Importar fatura' });
        await user.click(toggle);
        await user.click(toggle);
        expect(within(dialog).getByLabelText('Descrição')).toBeTruthy();
    });

    it('points to the cards page when no card has a closing day', async () => {
        const user = userEvent.setup();
        renderHeader([{ id: 'card-b', name: 'Sem ciclo', closingDay: null }] as never);
        await user.click(screen.getByRole('button', { name: 'Nova despesa' }));
        await user.click(screen.getByRole('switch', { name: 'Importar fatura' }));
        expect(screen.getByRole('link', { name: 'Cartões e faturas' }).getAttribute('href')).toBe('/cards');
    });
});

describe('Nova despesa from the cards page', () => {
    it('opens the same dialog on "Importar fatura", with the filtered card picked', async () => {
        const user = userEvent.setup();
        render(
            <LiveListProvider>
                <NewCardExpense
                    categories={[]}
                    cardId="card-b"
                    month="2026-11"
                    cards={[
                        { id: 'card-a', name: 'Nubank', closingDay: 26 },
                        { id: 'card-b', name: 'Inter', closingDay: 5 },
                    ]}
                />
            </LiveListProvider>,
        );
        await user.click(screen.getByRole('button', { name: 'Nova despesa' }));
        const dialog = screen.getByRole('dialog', { name: 'Nova despesa' });
        expect(within(dialog).getByRole('switch', { name: 'Importar fatura' }).getAttribute('aria-checked')).toBe(
            'true',
        );
        expect((within(dialog).getByRole('combobox', { name: 'Cartão' }) as HTMLInputElement).value).toBe('Inter');

        // Off, it is the expense form, starting on Crédito with that card.
        await user.click(within(dialog).getByRole('switch', { name: 'Importar fatura' }));
        expect(within(dialog).getByLabelText('Descrição')).toBeTruthy();
        expect((within(dialog).getByLabelText('Forma de pagamento') as HTMLInputElement).value).toBe('Crédito');
        expect((within(dialog).getByLabelText('Cartão') as HTMLInputElement).value).toBe('Inter');
    });
});
