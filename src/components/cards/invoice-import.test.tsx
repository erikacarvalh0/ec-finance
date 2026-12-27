// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InvoiceImport } from './invoice-import';
import { render } from '@/test/render';
import { withFileReader } from '@/test/import-file';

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
    `nubank:${date}:${cents}:${description.toLowerCase()}`;

const line = { id: 'nubank-payment:2026-11-20:50000', paidAt: '2026-11-20', amountInCents: '50000' };
const match = (status: string, balanceInCents = '50000') => ({
    period: '2026-11',
    status,
    balanceInCents,
    payments: status === 'RECORDED' ? [] : [line],
});
const onlyPayment = 'date,title,amount\n2026-11-20,Pagamento recebido,-500.00';

async function openAndUpload(text = csv) {
    const user = userEvent.setup();
    render(<InvoiceImport cardId="card-a" period="2026-12" closingDay={3} />);
    await user.click(screen.getByRole('button', { name: 'Importar fatura' }));
    const dialog = screen.getByRole('dialog', { name: 'Importar fatura' });
    await user.upload(within(dialog).getByLabelText('Arquivo da fatura (PDF, XLSX, CSV ou OFX)'), file(text));
    return { user, dialog };
}

describe('InvoiceImport', () => {
    it('previews the file, then imports only the new charges', async () => {
        const padaria = idOf('Padaria', '2026-11-05', '1890');
        const livraria = idOf('Livraria', '2026-11-10', '12000');
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(ok(match('SETTLES')))
            .mockResolvedValueOnce(
                ok({
                    toImport: [
                        {
                            providerTransactionId: livraria,
                            suggestedCategory: { id: null, name: 'Compras', color: '#FF7043' },
                        },
                    ],
                    duplicates: [{ providerTransactionId: padaria }],
                    conflicts: [],
                }),
            )
            .mockResolvedValueOnce(ok({ importedCount: 1, duplicateCount: 0, fixedCount: 1 }))
            .mockResolvedValueOnce(ok({ payment: {} }));
        vi.stubGlobal('fetch', withFileReader(fetchMock));
        const { user, dialog } = await openAndUpload();

        expect(await within(dialog).findByText('1 novo(s) · 1 já importado(s) · 0 ignorado(s)')).toBeTruthy();
        expect(fetchMock.mock.calls[0][0]).toBe('/api/cards/card-a/invoices/2026-12/imported-payments');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual([line]);
        const preview = JSON.parse(fetchMock.mock.calls[1][1].body);
        expect(fetchMock.mock.calls[1][0]).toBe('/api/transactions/import-preview');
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
            expect.stringMatching(/05\/11\/2026Padaria—R\$ 18,90Já importado/),
            expect.stringMatching(/10\/11\/2026LivrariaComprasR\$ 120,00Novo/),
        ]);
        expect(within(dialog).getByText(/não traz o total da fatura.*somam R\$\s138,90/)).toBeTruthy();
        expect(within(dialog).getByText(/Serão criadas: Compras\./)).toBeTruthy();
        const pay = within(dialog).getByRole('checkbox', {
            name: /Marcar a fatura de novembro de 2026 como paga \(R\$\s500,00 em 20\/11\/2026\)/,
        }) as HTMLInputElement;
        expect(pay.checked).toBe(true);

        await user.click(within(dialog).getByRole('button', { name: 'Importar 1 lançamento' }));
        expect(
            await screen.findByText(
                '1 lançamento importado. 1 veio marcado como fixo. Fatura de novembro de 2026 marcada como paga.',
            ),
        ).toBeTruthy();
        expect(fetchMock.mock.calls[3][0]).toBe('/api/cards/card-a/invoices/2026-11/payments');
        expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({
            amountInCents: '50000',
            paidAt: '2026-11-20',
            idempotencyKey: line.id,
        });
        expect(fetchMock.mock.calls[2][0]).toBe('/api/transactions/import');
        expect(
            JSON.parse(fetchMock.mock.calls[2][1].body).transactions.map((t: { description: string }) => t.description),
        ).toEqual(['Livraria']);
    });

    it('reads a PDF on the server, checks its total and imports charges and refunds', async () => {
        const padaria = idOf('Padaria', '2026-11-05', '1890');
        const estorno = idOf('Estorno de loja', '2026-11-20', '-500');
        const row = (providerTransactionId: string, description: string, date: string, amountInCents: string) => ({
            providerTransactionId,
            description,
            amountInCents,
            occurredAt: `${date}T12:00:00-03:00`,
            date,
            outsidePeriod: false,
        });
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                ok({
                    rows: [
                        {
                            ...row(padaria, 'Padaria', '2026-11-05', '1890'),
                            outsidePeriod: true,
                            foreignAmount: 'USD 3,50',
                        },
                        row(estorno, 'Estorno de loja', '2026-11-20', '-500'),
                    ],
                    skipped: [],
                    payments: [],
                    cards: ['1111', '2222'],
                    statement: {
                        dueDate: '2026-12-03',
                        cycle: { from: '2026-10-27', to: '2026-11-26' },
                        totalInCents: '1390',
                        readTotalInCents: '1390',
                        suggestedClosingDay: 27,
                    },
                }),
            )
            .mockResolvedValueOnce(
                ok({
                    toImport: [{ providerTransactionId: padaria }, { providerTransactionId: estorno }],
                    duplicates: [],
                    conflicts: [],
                }),
            )
            .mockResolvedValueOnce(ok({ importedCount: 2, duplicateCount: 0 }));
        vi.stubGlobal('fetch', fetchMock);
        const user = userEvent.setup();
        render(<InvoiceImport cardId="card-a" period="2026-12" closingDay={3} />);
        await user.click(screen.getByRole('button', { name: 'Importar fatura' }));
        const dialog = screen.getByRole('dialog', { name: 'Importar fatura' });
        await user.upload(
            within(dialog).getByLabelText('Arquivo da fatura (PDF, XLSX, CSV ou OFX)'),
            new File(['%PDF-1.4'], 'Nubank_2026-12-03.pdf', { type: 'application/pdf' }),
        );

        expect(await within(dialog).findByText(/Conferido: os lançamentos somam R\$ 13,90/)).toBeTruthy();
        expect(within(dialog).getByText(/finais 1111 e 2222\. Os lançamentos de todos/)).toBeTruthy();
        expect(within(dialog).getByText('USD 3,50')).toBeTruthy();
        expect(within(dialog).queryByText(/não traz o total/)).toBeNull();
        expect(
            within(dialog).getByText(/não cai.*O cartão está com fechamento no dia 3, mas esta fatura segue o dia 27/),
        ).toBeTruthy();
        expect(fetchMock.mock.calls[0][0]).toBe('/api/transactions/import-file');
        const form = fetchMock.mock.calls[0][1].body as FormData;
        expect([form.get('period'), form.get('closingDay'), (form.get('file') as File).name]).toEqual([
            '2026-12',
            '3',
            'Nubank_2026-12-03.pdf',
        ]);
        expect(within(dialog).getByRole('row', { name: /Estorno de loja/ }).textContent).toMatch(/-R\$\s?5,00/);

        await user.click(within(dialog).getByRole('button', { name: 'Importar 2 lançamentos' }));
        expect(await screen.findByText('2 lançamentos importados.')).toBeTruthy();
        expect(
            JSON.parse(fetchMock.mock.calls[2][1].body).transactions.map(
                (t: { amountInCents: string }) => t.amountInCents,
            ),
        ).toEqual(['1890', '-500']);
    });

    it('shows the reason when the server cannot read the PDF', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: false,
                status: 422,
                json: async () => ({ error: 'Não encontrei os lançamentos neste PDF.' }),
            }),
        );
        const user = userEvent.setup();
        render(<InvoiceImport cardId="card-a" period="2026-12" closingDay={3} />);
        await user.click(screen.getByRole('button', { name: 'Importar fatura' }));
        const dialog = screen.getByRole('dialog', { name: 'Importar fatura' });
        await user.upload(
            within(dialog).getByLabelText('Arquivo da fatura (PDF, XLSX, CSV ou OFX)'),
            new File(['%PDF'], 'extrato.pdf', { type: 'application/pdf' }),
        );
        expect(await within(dialog).findByText('Não encontrei os lançamentos neste PDF.')).toBeTruthy();
    });

    it('explains a file it cannot read, and stops there', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', withFileReader(fetchMock));
        const { dialog } = await openAndUpload('nome,preco\nX,1');
        expect(await within(dialog).findByText(/Não reconheci as colunas/)).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('says when there is nothing new to import', async () => {
        const id = idOf('Padaria', '2026-11-05', '1890');
        vi.stubGlobal(
            'fetch',
            withFileReader(
                vi
                    .fn()
                    .mockResolvedValue(
                        ok({ toImport: [], duplicates: [{ providerTransactionId: id }], conflicts: [] }),
                    ),
            ),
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
            withFileReader(
                vi
                    .fn()
                    .mockResolvedValue(
                        ok({ toImport: [{ providerTransactionId: id }], duplicates: [], conflicts: [] }),
                    ),
            ),
        );
        const { dialog } = await openAndUpload('date,title,amount\n2026-12-10,Cinema,40.00');
        expect(
            await within(dialog).findByText(/1 lançamento\(s\) novo\(s\) não cai\(em\) na fatura de dezembro de 2026/),
        ).toBeTruthy();
    });

    it('records the payment alone when the purchases were already imported', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(ok(match('SETTLES')))
            .mockResolvedValueOnce(ok({ payment: {} }));
        vi.stubGlobal('fetch', withFileReader(fetchMock));
        const { user, dialog } = await openAndUpload(onlyPayment);
        await user.click(await within(dialog).findByRole('button', { name: 'Registrar pagamento' }));
        expect(await screen.findByText('Fatura de novembro de 2026 marcada como paga.')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('leaves a partial payment for the user to choose', async () => {
        vi.stubGlobal('fetch', withFileReader(vi.fn().mockResolvedValue(ok(match('PARTIAL', '80000')))));
        const { user, dialog } = await openAndUpload(onlyPayment);
        const pay = (await within(dialog).findByRole('checkbox', { name: /faltam R\$\s300,00/ })) as HTMLInputElement;
        expect(pay.checked).toBe(false);
        expect(within(dialog).getByRole('button', { name: 'Nada novo para importar' })).toBeTruthy();
        await user.click(pay);
        expect(within(dialog).getByRole('button', { name: 'Registrar pagamento' })).toBeTruthy();
    });

    it.each([
        ['EXCEEDS', /Podem faltar compras nessa fatura/],
        ['RECORDED', /já está registrado/],
    ])('only explains a payment it cannot record (%s)', async (status, text) => {
        vi.stubGlobal('fetch', withFileReader(vi.fn().mockResolvedValue(ok(match(status, '30000')))));
        const { dialog } = await openAndUpload(onlyPayment);
        expect(await within(dialog).findByText(text)).toBeTruthy();
        expect(within(dialog).queryByRole('checkbox')).toBeNull();
    });

    it('says the purchases were saved when only the payment fails', async () => {
        const id = idOf('Padaria', '2026-11-05', '1890');
        vi.stubGlobal(
            'fetch',
            withFileReader(
                vi
                    .fn()
                    .mockResolvedValueOnce(ok(match('SETTLES')))
                    .mockResolvedValueOnce(
                        ok({ toImport: [{ providerTransactionId: id }], duplicates: [], conflicts: [] }),
                    )
                    .mockResolvedValueOnce(ok({ importedCount: 1 }))
                    .mockResolvedValueOnce({ ok: false, json: async () => ({}) }),
            ),
        );
        const { user, dialog } = await openAndUpload(
            'date,title,amount\n2026-11-05,Padaria,18.90\n2026-11-20,Pagamento recebido,-500.00',
        );
        await user.click(await within(dialog).findByRole('button', { name: 'Importar 1 lançamento' }));
        expect(await screen.findByText(/1 lançamento importado\. Não foi possível registrar o pagamento/)).toBeTruthy();
    });

    it('keeps the payment of an invoice that is not here, for a notice on its month', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(ok(match('NO_INVOICE', '0')))
            .mockResolvedValueOnce({ ok: true });
        vi.stubGlobal('fetch', withFileReader(fetchMock));
        const { user, dialog } = await openAndUpload(onlyPayment);
        const keep = (await within(dialog).findByRole('checkbox', {
            name: /Avisar nas despesas desse mês/,
        })) as HTMLInputElement;
        expect(keep.checked).toBe(true);
        await user.click(within(dialog).getByRole('button', { name: 'Salvar aviso' }));
        expect(await screen.findByText('O aviso aparece em Despesas e em Cartões, em novembro de 2026.')).toBeTruthy();
        expect(fetchMock.mock.calls[1][0]).toBe('/api/cards/card-a/invoices/2026-12/imported-payments');
        expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
    });

    it('asks for the password of a protected PDF, and sends it only to read the file', async () => {
        const locked = (error: string) => ({
            ok: false,
            status: 422,
            json: async () => ({ error, needsPassword: true }),
        });
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(locked('Este PDF tem senha.'))
            .mockResolvedValueOnce(locked('A senha não abre este PDF.'))
            .mockResolvedValueOnce(
                ok({
                    rows: [],
                    skipped: [],
                    payments: [],
                    statement: { totalInCents: null, readTotalInCents: '0', suggestedClosingDay: null },
                }),
            );
        vi.stubGlobal('fetch', fetchMock);
        const { user, dialog } = await openAndUpload('%PDF-1.4');
        expect(await within(dialog).findByText('Este PDF tem senha.')).toBeTruthy();
        const field = within(dialog).getByLabelText('Senha do PDF');
        expect(field.getAttribute('type')).toBe('password');
        await user.type(field, '111{Enter}');
        expect(await within(dialog).findByText('A senha não abre este PDF.')).toBeTruthy();
        await user.type(within(dialog).getByLabelText('Senha do PDF'), '22');
        await user.click(within(dialog).getByRole('button', { name: 'Abrir fatura' }));
        expect(await within(dialog).findByText(/Não encontrei o total da fatura no arquivo/)).toBeTruthy();
        expect(within(dialog).queryByLabelText('Senha do PDF')).toBeNull();
        expect(fetchMock.mock.calls.map(([, init]) => (init.body as FormData).get('password'))).toEqual([
            null,
            '111',
            '11122',
        ]);
    });
});
