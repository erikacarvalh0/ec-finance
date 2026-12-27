// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { PDF_INVOICES, TEXT_INVOICES } from '@/test/invoices';
import { buildTextPdf } from '@/test/pdf';
import { buildXlsx, portoInvoice } from '@/test/xlsx';
import { readInvoice } from './read-invoice';

const target = { period: '2026-09', closingDay: 3 };
const october = { period: '2026-10', closingDay: 3 };
const bytes = (text: string) => new TextEncoder().encode(text);

/** Date, installment and amount of every purchase; banks name the tax on purchases abroad differently. */
const expected = [
    '2026-07-12 MOVEIS TESTE 3/10 5930',
    '2026-09-05 MERCADO TESTE 100010',
    '2026-09-20 POSTO TESTE 15000',
    '2026-09-21 ESTORNO LOJA TESTE -3000',
    '2026-09-22 SITE EXTERIOR 2500',
    'IOF 100',
];
const summary = (rows: { date: string; description: string; amountInCents: string }[]) =>
    rows
        .map(({ date, description, amountInCents }) =>
            /IOF/.test(description)
                ? `IOF ${amountInCents}`
                : `${date} ${description
                      .replace(/ (SAO PAULO|CURITIBA)/, '')
                      .replace(' - Parcela', '')} ${amountInCents}`,
        )
        .sort();

describe('readInvoice', () => {
    it.each(Object.entries(PDF_INVOICES))('reads the PDF laid out like %s', async (_bank, build) => {
        const invoice = await readInvoice(build(), october);
        expect(summary(invoice.rows)).toEqual(expected);
        expect(invoice.payments.map(({ paidAt, amountInCents }) => [paidAt, amountInCents])).toEqual([
            ['2026-09-10', '50000'],
        ]);
        expect(invoice.statement).toMatchObject({ totalInCents: '120540', readTotalInCents: '120540' });
        expect(invoice.skipped).toEqual([]);
        // The installment goes to the month it is charged in.
        expect(invoice.rows.every((row) => !row.outsidePeriod)).toBe(true);
    });

    it.each(Object.entries(TEXT_INVOICES))('reads %s', async (_bank, text) => {
        const invoice = await readInvoice(bytes(text), october);
        expect(summary(invoice.rows)).toEqual(expected);
        expect(invoice.payments.map(({ paidAt, amountInCents }) => [paidAt, amountInCents])).toEqual([
            ['2026-09-10', '50000'],
        ]);
    });

    it('reads the same columns from a spreadsheet, below a title and with Excel dates', async () => {
        const invoice = await readInvoice(
            buildXlsx([
                [['Fatura do cartão'], [], ['Data', 'Descrição', 'Valor (R$)'], ['46270', 'MERCADO TESTE', '39.87']],
            ]),
            target,
        );
        expect(summary(invoice.rows)).toEqual(['2026-09-05 MERCADO TESTE 3987']);
    });

    it('reads the Porto Seguro spreadsheet', async () => {
        const { rows, payments, statement } = await readInvoice(portoInvoice(), { period: '2026-09', closingDay: 27 });
        expect(rows.map((r) => [r.date, r.occurredAt.slice(0, 10), r.description, r.amountInCents])).toEqual([
            ['2026-06-10', '2026-09-10', 'SEGURO TESTE - Parcela 4', '3990'],
            ['2026-09-05', '2026-09-05', 'PADARIA & CIA*Loja', '101890'],
            ['2026-09-12', '2026-09-12', 'LIVRARIA TESTE', '-2000'],
        ]);
        expect(payments).toEqual([
            { id: 'fatura-payment:2026-08-28:15000', paidAt: '2026-08-28', amountInCents: '15000' },
        ]);
        expect(statement).toMatchObject({ totalInCents: '103880', readTotalInCents: '103880' });
    });

    it('finds the cards and the amount in dollars, in PDF and CSV', async () => {
        const details = async (file: Uint8Array) => {
            const { cards, rows } = await readInvoice(file, october);
            return [cards, rows.filter((r) => r.foreignAmount).map((r) => [r.description, r.foreignAmount])];
        };
        const abroad = [['SITE EXTERIOR', 'USD 4,66']];
        expect(await details(PDF_INVOICES.Itaú())).toEqual([['1111'], abroad]);
        expect((await details(PDF_INVOICES.C6()))[1]).toEqual(abroad);
        expect(await details(bytes(TEXT_INVOICES['C6 (CSV)']))).toEqual([['1111', '2222'], abroad]);
        for (const bank of ['Santander', 'Inter', 'Mercado Pago'] as const)
            expect((await readInvoice(PDF_INVOICES[bank](), october)).cards).toEqual(['1111']);
        expect((await readInvoice(portoInvoice(), { period: '2026-09', closingDay: 27 })).cards).toEqual([
            '1111',
            '2222',
        ]);
    });

    it('cleans the store but keeps the id of the text as printed', async () => {
        const { rows } = await readInvoice(bytes('data;descricao;valor\n05/09/2026;PG *LOJA TESTE;10,00'), target);
        expect(rows).toMatchObject([
            { description: 'LOJA TESTE', providerTransactionId: 'fatura:2026-09-05:1000:pg *loja teste' },
        ]);
    });

    it('reads text in the old Windows encoding', async () => {
        const text = Uint8Array.from('data;descrição;valor\n05/09/2026;Pão;10,00', (char) => char.charCodeAt(0));
        expect(summary((await readInvoice(text, target)).rows)).toEqual(['2026-09-05 Pão 1000']);
    });

    it('turns around a table with negative purchases', async () => {
        const text =
            'data;descricao;valor\n05/09/2026;Mercado;-10,00\n06/09/2026;Posto;-20,00\n07/09/2026;Pagamento;5,00';
        const invoice = await readInvoice(bytes(text), target);
        expect(invoice.rows.map((row) => row.amountInCents)).toEqual(['1000', '2000']);
        expect(invoice.payments).toHaveLength(1);
    });

    it('suggests the closing day printed when the card has another', async () => {
        const invoice = await readInvoice(PDF_INVOICES.C6(), { period: '2026-10', closingDay: 22 });
        expect(invoice.statement?.suggestedClosingDay).toBe(3);
    });

    it('explains the files it cannot read', async () => {
        const fails = (file: Uint8Array) => expect(readInvoice(file, target)).rejects;
        await fails(bytes('')).toThrow('O arquivo está vazio.');
        await fails(bytes('nome,preco\nX,1')).toThrow('Não reconheci as colunas');
        await fails(Uint8Array.from([0x89, 0x50, 0, 0])).toThrow('Não reconheci o arquivo');
        await fails(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0])).toThrow('.xls antigas');
        await fails(bytes('OFXHEADER:100\n<OFX></OFX>')).toThrow('não tem lançamentos');
        await fails(buildTextPdf([])).toThrow(/imagem escaneada.*CSV, Excel \(XLSX\) ou OFX/);
        await fails(new Uint8Array(2 * 1024 * 1024 + 1)).toThrow('passa de 2 MB');
        await fails(buildTextPdf([{ page: 1, x: 50, y: 700, text: 'Contrato do cartão' }])).toThrow(
            'Não encontrei os lançamentos',
        );
    });

    it('is quick with files made to be slow', async () => {
        const spaces = ' '.repeat(400_000);
        const started = Date.now();
        const tries = [
            `data;descricao;valor\n05/09/2026;a${spaces}parc;1,00`,
            Array.from({ length: 480 }, () => `05/09/2026;${'9/'.repeat(1500)};1,00`)
                .join('\n')
                .replace(/^/, 'data;descricao;valor\n'),
            ';'.repeat(1_900_000),
            `OFXHEADER:100<OFX>${'<STMTTRN>'.repeat(200_000)}`,
        ];
        for (const text of tries) await readInvoice(bytes(text), target).catch(() => null);
        const crowded = Array.from({ length: 20_000 }, (_, index) => ({
            page: 1,
            x: index / 40,
            y: 700,
            text: '05/09 a',
        }));
        await readInvoice(buildTextPdf(crowded), target).catch(() => null);
        // Half a second on a laptop, and several on a busy CI machine. A reader that slows down with the square of the size takes minutes.
        expect(Date.now() - started).toBeLessThan(20_000);
    }, 30_000);
});
