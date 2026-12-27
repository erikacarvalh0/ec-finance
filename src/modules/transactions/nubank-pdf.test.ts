import { describe, expect, it } from 'vitest';
import { InvoiceFileError } from './invoice-rows';
import { parseNubankInvoicePdf } from './nubank-pdf';
import type { PdfTextItem } from './pdf-lines';

// Invented invoice laid out like the Nubank PDF: cycle 27 OCT–26 NOV, due 03 DEC,
// so the card closes on day 27 (the first day of the next cycle) and the app files it under 2026-11.
const target = { period: '2026-11', closingDay: 27 };

/** A line of cells at height `y`; `[x, text]` pairs. The date sits 1pt higher, as in the real file. */
function row(page: number, y: number, cells: [number, string][]): PdfTextItem[] {
    return cells.map(([x, text]) => ({ page, x, y: x === 123 ? y + 1 : y, text }));
}
const header = (page: number) => [
    ...row(page, 782, [
        [325, 'FATURA 03 DEZ 2026'],
        [437, 'EMISSÃO E ENVIO 26 NOV 2026'],
    ]),
];
const summary: PdfTextItem[] = [
    ...header(2),
    // Installment simulation: also labelled "Total a pagar", with one value per option.
    ...row(2, 415, [
        [318, 'Total a pagar'],
        [395, 'R$ 9.736,07'],
        [478, 'R$ 10.262,54'],
    ]),
    ...row(2, 600, [
        [140, 'Total a pagar'],
        [452, 'R$ 446,63'],
    ]),
];
const transactions: PdfTextItem[] = [
    ...header(3),
    ...row(3, 734, [[130, 'DE 27 OUT A 26 NOV']]),
    ...row(3, 732, [[50, 'TRANSAÇÕES']]),
    ...row(3, 666, [
        [119, 'Titular Teste'],
        [489, 'R$ 446,63'],
    ]),
    ...row(3, 639, [
        [123, '27 OUT'],
        [172, '•••• 1111'],
        [214, 'Loja de Móveis - Parcela 3/10'],
        [501, 'R$ 250,00'],
    ]),
    ...row(3, 617, [
        [123, '05 NOV'],
        [172, '•••• 1111'],
        [214, 'Padaria Pão Quente'],
        [503, 'R$ 18,90'],
    ]),
    ...row(3, 595, [
        [123, '05 NOV'],
        [172, '•••• 1111'],
        [214, 'Padaria Pão Quente'],
        [503, 'R$ 18,90'],
    ]),
    // A purchase without card digits (NuPay) followed by its conversion note.
    ...row(3, 573, [
        [123, '10 NOV'],
        [185, 'Loja Online - NuPay'],
        [496, 'R$ 120,00'],
    ]),
    ...row(3, 559, [[214, 'USD 20.00']]),
    ...row(3, 551, [
        [123, '20 NOV'],
        [185, 'Estorno de "Loja Online"'],
        [498, '−R$ 35,50'],
    ]),
    ...row(3, 537, [[201, 'Estorno referente a compra em Loja Online']]),
    ...row(3, 529, [
        [123, '26 NOV'],
        [185, 'IOF de "Assinatura"'],
        [507, 'R$ 1,04'],
    ]),
    ...row(3, 507, [
        [123, '26 NOV'],
        [172, '•••• 1111'],
        [214, 'Mercado Bom Preço'],
        [500, 'R$ 73,29'],
    ]),
    ...row(3, 152, [
        [119, 'Pagamentos'],
        [485, '-R$ 900,00'],
    ]),
    ...row(3, 125, [
        [185, 'Pagamento em 28 OUT'],
        [484, '−R$ 900,00'],
    ]),
];

describe('parseNubankInvoicePdf', () => {
    const result = parseNubankInvoicePdf([...transactions, ...summary], target);

    it('reads every dated transaction line with its amount and the card digits removed', () => {
        expect(result.rows.map((r) => [r.date, r.description, r.amountInCents])).toEqual([
            ['2026-10-27', 'Loja de Móveis - Parcela 3/10', '25000'],
            ['2026-11-05', 'Padaria Pão Quente', '1890'],
            ['2026-11-05', 'Padaria Pão Quente', '1890'],
            ['2026-11-10', 'Loja Online - NuPay', '12000'],
            ['2026-11-20', 'Estorno de "Loja Online"', '-3550'],
            ['2026-11-26', 'IOF de "Assinatura"', '104'],
            ['2026-11-26', 'Mercado Bom Preço', '7329'],
        ]);
        expect(result.rows.every((r) => !r.outsidePeriod)).toBe(true);
        expect(result.skipped).toEqual([]);
    });

    it('gives identical lines distinct, stable ids', () => {
        const ids = result.rows.map((r) => r.providerTransactionId);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids[2]).toBe('nubank:2026-11-05:1890:padaria pão quente#2');
    });

    it('checks the lines read against the printed total', () => {
        expect(result.statement).toEqual({
            dueDate: '2026-12-03',
            cycle: { from: '2026-10-27', to: '2026-11-26' },
            totalInCents: '44663',
            readTotalInCents: '44663',
            suggestedClosingDay: null,
        });
    });

    it('leaves a payment of the previous invoice listed among the purchases out of the sum', () => {
        const payment = row(3, 628, [
            [123, '27 OUT'],
            [185, 'Pagamento em 27 OUT'],
            [484, '−R$ 900,00'],
        ]);
        const { statement, rows, payments } = parseNubankInvoicePdf([...transactions, ...payment, ...summary], target);
        expect(statement.readTotalInCents).toBe(statement.totalInCents);
        expect(rows).toHaveLength(7);
        // The "Pagamentos" list may repeat it: it is read once.
        expect(payments).toEqual([
            { id: 'nubank-payment:2026-10-27:90000', paidAt: '2026-10-27', amountInCents: '90000' },
        ]);
    });

    it('reads the payments list, which has no date column', () => {
        expect(result.payments).toEqual([
            { id: 'nubank-payment:2026-10-28:90000', paidAt: '2026-10-28', amountInCents: '90000' },
        ]);
    });

    it('suggests a closing day only when it puts the purchases in the invoice', () => {
        const suggested = (closingDay: number, period = '2026-11') =>
            parseNubankInvoicePdf([...transactions, ...summary], { period, closingDay }).statement.suggestedClosingDay;
        expect(suggested(5)).toBe(27);
        // One day later than printed, with the same purchases in place: nothing to adjust.
        const early = transactions.filter((item) => item.y < 630 || item.y > 645);
        expect(
            parseNubankInvoicePdf([...early, ...summary], { period: '2026-11', closingDay: 28 }).statement
                .suggestedClosingDay,
        ).toBeNull();
        // The wrong month was picked: another closing day would not help.
        expect(suggested(27, '2026-12')).toBeNull();
    });

    it('takes the year of December purchases from a January invoice', () => {
        const january: PdfTextItem[] = [
            ...row(1, 782, [[325, 'FATURA 03 JAN 2027']]),
            ...row(1, 732, [[50, 'TRANSAÇÕES']]),
            ...row(1, 639, [
                [123, '20 DEZ'],
                [214, 'Presente'],
                [501, 'R$ 80,00'],
            ]),
            ...row(1, 617, [
                [123, '02 JAN'],
                [214, 'Café'],
                [501, 'R$ 9,00'],
            ]),
        ];
        const { rows, statement } = parseNubankInvoicePdf(january, { period: '2026-12', closingDay: 27 });
        expect(rows.map((r) => r.date)).toEqual(['2026-12-20', '2027-01-02']);
        expect(rows.map((r) => r.outsidePeriod)).toEqual([false, true]);
        expect(statement).toMatchObject({ dueDate: '2027-01-03', cycle: null, totalInCents: null });
    });

    it('finds the card and the amount in dollars below a purchase', () => {
        expect(result.cards).toEqual(['1111']);
        expect(result.rows.filter((r) => r.foreignAmount).map((r) => [r.description, r.foreignAmount])).toEqual([
            ['Loja Online - NuPay', 'USD 20,00'],
        ]);
    });

    it('rejects a PDF that is not a Nubank card invoice', () => {
        expect(() => parseNubankInvoicePdf(row(1, 700, [[50, 'Extrato da conta']]), target)).toThrow(InvoiceFileError);
    });
});
