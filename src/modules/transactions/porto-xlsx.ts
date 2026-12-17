import {
    createRowCollector,
    InvoiceFileError,
    isInvoicePayment,
    parseAmount,
    shiftMonths,
    type InvoiceStatement,
    type ParsedInvoice,
} from './invoice-rows';
import type { SheetRow } from './xlsx';

const plain = (text = '') => text.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * "PADARIA TESTE*Loja      SAO PAULO     BR" → the store, without its city and
 * country. "LOJA  PA/04     BR" is the 4th installment; the file does not say
 * how many there are.
 */
function readDescription(text: string) {
    const parts = text.trim().split(/\s{2,}/);
    if (parts.length > 1 && /^[A-Z]{2}$/.test(parts.at(-1)!)) parts.pop();
    const at = parts.findIndex((part, index) => index > 0 && /^PA\/\d{1,2}$/i.test(part));
    const installment = at > 0 ? Number(parts.splice(at, 1)[0].slice(3)) : 0;
    if (parts.length > 1) parts.pop();
    const store = parts.join(' ');
    return { description: installment ? `${store} - Parcela ${installment}` : store, installment };
}

/**
 * "10/06" has no year: the latest one that does not put the charge after the
 * month of the invoice. Installments carry the date of the purchase, so what
 * counts for them is the month they are charged in.
 */
function readDate(text: string, installment: number, lastMonth: string) {
    const match = /^(\d{2})\/(\d{2})$/.exec(text.trim());
    if (!match) return null;
    const [, day, month] = match;
    for (let year = Number(lastMonth.slice(0, 4)); year > Number(lastMonth.slice(0, 4)) - 9; year--) {
        const date = `${year}-${month}-${day}`;
        const parsed = new Date(`${date}T12:00:00Z`);
        // 29/02 only exists in some years.
        if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) continue;
        if (shiftMonths(date, Math.max(installment - 1, 0)).slice(0, 7) <= lastMonth) return date;
    }
    return null;
}

/**
 * Reads a Porto Seguro credit card invoice exported as a spreadsheet: one sheet
 * for purchases in Brazil and one for those abroad, each with a block per card
 * (holder, charges, TOTAL). Columns: A date, B description, C credit, D debit,
 * E total. The payment of the previous invoice is listed as a credit and left
 * out of the totals. `fileName` usually has the invoice's date, which gives the
 * year; without it, the invoice being imported does.
 */
export function parsePortoInvoice(
    sheets: SheetRow[][],
    target: { period: string; closingDay: number },
    fileName = '',
): ParsedInvoice & { statement: InvoiceStatement } {
    const invoices = sheets.filter((rows) =>
        rows.some(({ cells }) => plain(cells.C) === 'credito' && plain(cells.D) === 'debito'),
    );
    if (invoices.length === 0)
        throw new InvoiceFileError('Esta planilha não parece uma fatura do cartão Porto Seguro.');
    const lastMonth = /(20\d{2}-(?:0[1-9]|1[0-2]))-\d{2}/.exec(fileName)?.[1] ?? target.period;

    const collector = createRowCollector({ ...target, source: 'porto' });
    const amount = (text?: string) => (text?.trim() ? parseAmount(text) : BigInt(0));
    let total: bigint | null = null;
    let readTotal = BigInt(0);
    for (const { line, cells } of invoices.flat()) {
        if (plain(cells.A) === 'total') {
            const cents = amount(cells.E);
            if (cents !== null) total = (total ?? BigInt(0)) + cents;
            continue;
        }
        // Headings and card holders have no date.
        if (!/^\d{2}\/\d{2}$/.test(cells.A?.trim() ?? '')) continue;
        const { description, installment } = readDescription(cells.B ?? '');
        const date = readDate(cells.A, installment, lastMonth);
        const [credit, debit] = [amount(cells.C), amount(cells.D)];
        if (!description || !date || credit === null || debit === null) {
            collector.skip(line, description, 'Linha inválida: data, descrição ou valor.');
            continue;
        }
        const cents = debit - credit;
        if (!isInvoicePayment(description, cents)) readTotal += cents;
        collector.add(line, date, description, cents);
    }
    return {
        ...collector.result(),
        statement: {
            totalInCents: total?.toString() ?? null,
            readTotalInCents: readTotal.toString(),
            suggestedClosingDay: null,
        },
    };
}
