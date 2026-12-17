// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { buildXlsx, buildZip, portoInvoice } from '@/test/xlsx';
import { parsePortoInvoice } from './porto-xlsx';
import { readXlsx } from './xlsx';

const target = { period: '2026-09', closingDay: 27 };
const parse = (rows: string[][], fileName?: string, to = target) =>
    parsePortoInvoice(readXlsx(buildXlsx([[['', '', 'Crédito', 'Débito', 'Total', 'Cartão'], ...rows]])), to, fileName);

describe('parsePortoInvoice', () => {
    it('reads the purchases and refunds of every card, checked against the totals', () => {
        const { rows, skipped, payments, statement } = parsePortoInvoice(readXlsx(portoInvoice()), target);
        expect(rows.map((r) => [r.date, r.occurredAt.slice(0, 10), r.description, r.amountInCents])).toEqual([
            ['2026-06-10', '2026-09-10', 'SEGURO TESTE - Parcela 4', '3990'],
            ['2026-09-05', '2026-09-05', 'PADARIA & CIA*Loja', '101890'],
            ['2026-09-12', '2026-09-12', 'LIVRARIA TESTE', '-2000'],
        ]);
        expect(rows.every((r) => !r.outsidePeriod)).toBe(true);
        expect(rows[1].providerTransactionId).toBe('porto:2026-09-05:101890:padaria & cia*loja');
        expect(skipped).toEqual([]);
        // The payment of the previous invoice is not a purchase.
        expect(payments).toEqual([
            { id: 'porto-payment:2026-08-28:15000', paidAt: '2026-08-28', amountInCents: '15000' },
        ]);
        expect(statement).toEqual({ totalInCents: '103880', readTotalInCents: '103880', suggestedClosingDay: null });
    });

    it('finds the year of each date', () => {
        const january = { period: '2027-01', closingDay: 27 };
        const dates = (rows: string[][], name?: string, to = january) => parse(rows, name, to).rows.map((r) => r.date);
        expect(
            dates([
                ['28/12', 'LOJA A  SANTOS  BR', '', '1.00'],
                ['03/01', 'LOJA B  SANTOS  BR', '', '1.00'],
                // The 14th installment of a purchase made more than a year before.
                ['10/12', 'LOJA C  PA/14  BR', '', '1.00'],
            ]),
        ).toEqual(['2026-12-28', '2027-01-03', '2025-12-10']);
        // The file's own date wins over the month chosen in the app.
        expect(
            dates([['27/09', 'LOJA A  SANTOS  BR', '', '1.00']], 'Fatura_Porto_Seguro_2026-09-30.xlsx', {
                period: '2026-08',
                closingDay: 27,
            }),
        ).toEqual(['2026-09-27']);
    });

    it('lists the lines it cannot read', () => {
        const { rows, skipped } = parse([
            ['31/02', 'LOJA A  SANTOS  BR', '', '1.00'],
            ['05/09', 'LOJA B  SANTOS  BR', '', 'abc'],
        ]);
        expect(rows).toEqual([]);
        expect(skipped.map((s) => s.line)).toEqual([2, 3]);
    });

    it('rejects other spreadsheets', () => {
        expect(() => parsePortoInvoice(readXlsx(buildXlsx([[['Data', 'Valor']]])), target)).toThrow(
            'não parece uma fatura do cartão Porto Seguro',
        );
    });
});

describe('readXlsx', () => {
    it('reads shared strings, numbers and empty cells', () => {
        const file = buildZip({
            'xl/sharedStrings.xml': '<sst><si><t>Olá</t></si><si><r><t>A &amp; </t></r><r><t>B</t></r></si></sst>',
            'xl/worksheets/sheet1.xml':
                '<x:worksheet><x:row r="1"><x:c r="A1" s="1" t="s"><x:v>1</x:v></x:c><x:c r="B1" s="2"/><x:c r="C1"><x:v>39.87</x:v></x:c></x:row></x:worksheet>',
        });
        expect(readXlsx(file)).toEqual([[{ line: 1, cells: { A: 'A & B', C: '39.87' } }]]);
    });

    it('refuses broken files and ones that unpack to too much', () => {
        const broken = portoInvoice().slice(0, 200);
        expect(() => readXlsx(broken)).toThrow('Não foi possível abrir a planilha.');
        expect(() => readXlsx(buildZip({ 'word/document.xml': '<a/>' }))).toThrow('Não foi possível abrir a planilha.');
        const bomb = buildZip({ 'xl/worksheets/sheet1.xml': ' '.repeat(5 * 1024 * 1024) });
        expect(bomb.length).toBeLessThan(10_000);
        expect(() => readXlsx(bomb)).toThrow('Não foi possível abrir a planilha.');
    });
});
