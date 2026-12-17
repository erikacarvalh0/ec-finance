import { describe, expect, it } from 'vitest';
import { InvoiceFileError } from './invoice-rows';
import { hasInvoiceHeader, parseCsv, parseInvoiceTable } from './invoice-table';

const parse = (text: string, card: { period: string; closingDay: number }) =>
    parseInvoiceTable(
        [[',', ';'].map((separator) => parseCsv(text, separator)).find(hasInvoiceHeader) ?? parseCsv(text, ',')],
        card,
    );

// Invented data in the shape of a Nubank invoice export. Closing day 3: the
// 2026-12 invoice covers purchases from 2026-11-04 to 2026-12-03.
const card = { period: '2026-12', closingDay: 3 };
const csv = [
    'date,title,amount',
    '2026-11-05,Padaria Pão Quente,18.90',
    '2026-11-10,"Livraria, Café e Cia",120.00',
    '2026-11-10,Padaria Pão Quente,18.90',
    '2026-11-10,Padaria Pão Quente,18.90',
    '2026-11-20,Pagamento recebido,-1500.00',
    '2026-11-21,Estorno de "Loja X",-35.50',
    '2026-09-15,Loja de Móveis - Parcela 3/10,250.00',
    '2026-12-01,Mercado Bom Preço,1234.5',
].join('\n');

describe('parseCsv', () => {
    it('reads quoted fields, doubled quotes, CRLF and semicolons', () => {
        expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n', ',')).toEqual([
            ['a', 'b'],
            ['x, y', 'say "hi"'],
        ]);
        expect(parseCsv('﻿data;valor\n01/12/2026;12,50\n\n', ';')).toEqual([
            ['data', 'valor'],
            ['01/12/2026', '12,50'],
        ]);
    });
});

describe('parseInvoiceTable, with the Nubank CSV', () => {
    const { rows, skipped, payments } = parse(csv, card);

    it('turns charges into import rows in cents, dated at noon in São Paulo', () => {
        expect(rows.map((r) => [r.description, r.amountInCents, r.occurredAt])).toEqual([
            ['Padaria Pão Quente', '1890', '2026-11-05T12:00:00-03:00'],
            ['Livraria, Café e Cia', '12000', '2026-11-10T12:00:00-03:00'],
            ['Padaria Pão Quente', '1890', '2026-11-10T12:00:00-03:00'],
            ['Padaria Pão Quente', '1890', '2026-11-10T12:00:00-03:00'],
            ['Estorno de "Loja X"', '-3550', '2026-11-21T12:00:00-03:00'],
            ['Loja de Móveis - Parcela 3/10', '25000', '2026-11-15T12:00:00-03:00'],
            ['Mercado Bom Preço', '123450', '2026-12-01T12:00:00-03:00'],
        ]);
        expect(rows.every((r) => !r.outsidePeriod)).toBe(true);
    });

    it('keeps refunds as negative credits and reads invoice payments apart', () => {
        expect(skipped).toEqual([]);
        expect(payments).toEqual([
            { id: 'nubank-payment:2026-11-20:150000', paidAt: '2026-11-20', amountInCents: '150000' },
        ]);
        expect(parse('date,title,amount\n2026-11-10,Ajuste,0.00', card).skipped[0].reason).toBe('Valor zero.');
    });

    it('moves an installment dated on the purchase into the imported invoice', () => {
        const parcel = rows.find((r) => r.description.includes('Parcela'))!;
        expect(parcel.date).toBe('2026-09-15');
        expect(parcel.occurredAt.slice(0, 10)).toBe('2026-11-15');
    });

    it('keeps an installment already dated inside the invoice', () => {
        const [row] = parse('date,title,amount\n2026-11-20,Curso - Parcela 2/6,99.00', card).rows;
        expect(row.occurredAt.slice(0, 10)).toBe('2026-11-20');
        expect(row.outsidePeriod).toBe(false);
    });

    it('gives stable, distinct ids so the same file imports as duplicates', () => {
        const ids = rows.map((r) => r.providerTransactionId);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids[2]).toBe('nubank:2026-11-10:1890:padaria pão quente');
        expect(ids[3]).toBe('nubank:2026-11-10:1890:padaria pão quente#2');
        expect(parse(csv, card).rows.map((r) => r.providerTransactionId)).toEqual(ids);
    });

    it('accepts the older export with a category column and Brazilian formats', () => {
        const old = 'date,category,title,amount\n2026-11-08,restaurante,Bistrô,"1.234,56"';
        expect(parse(old, card).rows[0]).toMatchObject({
            description: 'Bistrô',
            amountInCents: '123456',
            category: 'restaurante',
        });
        const br = 'data;descrição;valor\n08/11/2026;Bistrô;R$ 45,00';
        expect(parse(br, card).rows[0]).toMatchObject({ date: '2026-11-08', amountInCents: '4500' });
    });

    it('flags charges that belong to another invoice', () => {
        const [row] = parse('date,title,amount\n2026-12-10,Cinema,40.00', card).rows;
        expect(row.outsidePeriod).toBe(true);
    });

    it('lists invalid lines instead of failing the whole file', () => {
        const result = parse('date,title,amount\n2026-02-30,X,1.00\n2026-11-10,,2.00\n2026-11-10,Y,abc', card);
        expect(result.rows).toEqual([]);
        expect(result.skipped.map((s) => s.line)).toEqual([2, 3, 4]);
    });

    it('rejects files it cannot read', () => {
        expect(() => parse('', card)).toThrow(InvoiceFileError);
        expect(() => parse('foo,bar\n1,2', card)).toThrow('Não reconheci as colunas');
        const big = 'date,title,amount\n' + Array.from({ length: 501 }, () => '2026-11-10,X,1.00').join('\n');
        expect(() => parse(big, card)).toThrow('limite é 500');
    });
});
