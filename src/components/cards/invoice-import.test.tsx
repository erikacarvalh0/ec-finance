// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InvoiceImport } from './invoice-import';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

beforeAll(() => {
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
});

// Invented data. Closing day 3: the 2026-12 invoice covers 2026-11-04 to 2026-12-03.
const csv = [
    'date,title,amount',
    '2026-11-05,Padaria,18.90',
    '2026-11-10,Livraria,120.00',
    '2026-11-20,Pagamento recebido,-500.00',
].join('\n');
const file = (text: string, name = 'nubank-2026-12.csv') => new File([text], name, { type: 'text/csv' });
const ok = (body: unknown) => ({ ok: true, json: async () => body });
const idOf = (description: string, date: string, cents: string) =>
    `nubank-csv:${date}:${cents}:${description.toLowerCase()}`;

async function openAndUpload(text = csv) {
    const user = userEvent.setup();
    render(<InvoiceImport cardId="card-a" period="2026-12" closingDay={3} />);
    await user.click(screen.getByRole('button', { name: 'Importar fatura' }));
    const dialog = screen.getByRole('dialog', { name: 'Importar fatura do Nubank' });
    await user.upload(within(dialog).getByLabelText('Arquivo CSV da fatura'), file(text));
    return { user, dialog };
}

describe('InvoiceImport', () => {
    it('previews the file, then imports only the new charges', async () => {
        const padaria = idOf('Padaria', '2026-11-05', '1890');
        const livraria = idOf('Livraria', '2026-11-10', '12000');
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                ok({
                    toImport: [{ providerTransactionId: livraria }],
                    duplicates: [{ providerTransactionId: padaria }],
                    conflicts: [],
                }),
            )
            .mockResolvedValueOnce(ok({ importedCount: 1, duplicateCount: 0 }));
        vi.stubGlobal('fetch', fetchMock);
        const { user, dialog } = await openAndUpload();

        expect(await within(dialog).findByText('1 novo(s) · 1 já importado(s) · 1 ignorado(s)')).toBeTruthy();
        const preview = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(fetchMock.mock.calls[0][0]).toBe('/api/transactions/import-preview');
        expect(preview.cardId).toBe('card-a');
        expect(preview.transactions).toHaveLength(2);
        expect(preview.transactions[0]).toEqual({
            providerTransactionId: padaria,
            description: 'Padaria',
            amountInCents: '1890',
            occurredAt: '2026-11-05T12:00:00-03:00',
        });

        const rows = within(within(dialog).getByRole('table')).getAllByRole('row').slice(1);
        expect(rows.map((r) => r.textContent?.replace(/\s+/g, ' '))).toEqual([
            expect.stringMatching(/05\/11\/2026PadariaR\$ 18,90Já importado/),
            expect.stringMatching(/10\/11\/2026LivrariaR\$ 120,00Novo/),
        ]);
        await user.click(within(dialog).getByText('Linhas ignoradas (1)'));
        expect(within(dialog).getByText(/Linha 4: Pagamento recebido/)).toBeTruthy();

        await user.click(within(dialog).getByRole('button', { name: 'Importar 1 lançamento' }));
        expect(await within(dialog).findByText('1 lançamento importado.')).toBeTruthy();
        expect(fetchMock.mock.calls[1][0]).toBe('/api/transactions/import');
        expect(
            JSON.parse(fetchMock.mock.calls[1][1].body).transactions.map((t: { description: string }) => t.description),
        ).toEqual(['Livraria']);
    });

    it('explains a file it cannot read, without calling the API', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const { dialog } = await openAndUpload('nome,preco\nX,1');
        expect(await within(dialog).findByText(/Não reconheci as colunas/)).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('says when there is nothing new to import', async () => {
        const id = idOf('Padaria', '2026-11-05', '1890');
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(ok({ toImport: [], duplicates: [{ providerTransactionId: id }], conflicts: [] })),
        );
        const { dialog } = await openAndUpload('date,title,amount\n2026-11-05,Padaria,18.90');
        const button = (await within(dialog).findByRole('button', {
            name: 'Nada novo para importar',
        })) as HTMLButtonElement;
        expect(button.disabled).toBe(true);
    });

    it('warns about charges that fall in another invoice', async () => {
        const id = idOf('Cinema', '2026-12-10', '4000');
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(ok({ toImport: [{ providerTransactionId: id }], duplicates: [], conflicts: [] })),
        );
        const { dialog } = await openAndUpload('date,title,amount\n2026-12-10,Cinema,40.00');
        expect(
            await within(dialog).findByText(/1 lançamento\(s\) novo\(s\) não cai\(em\) na fatura de dezembro de 2026/),
        ).toBeTruthy();
    });
});
