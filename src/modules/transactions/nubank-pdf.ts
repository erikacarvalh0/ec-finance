import {
    createRowCollector,
    InvoiceFileError,
    isInvoicePayment,
    parseAmount,
    suggestClosingDay,
    type InvoiceStatement,
    type ParsedInvoice,
} from './invoice-rows';
import { cardEndings, foreignAmountIn } from './invoice-fields';
import { toLines, type PdfTextItem } from './pdf-lines';

export type NubankStatement = InvoiceStatement & {
    /** Due date printed on the invoice (YYYY-MM-DD). */
    dueDate: string;
    /** Billing cycle printed on the invoice, e.g. { from: '2026-10-27', to: '2026-11-26' }. */
    cycle: { from: string; to: string } | null;
};
export type ParsedNubankPdf = ParsedInvoice & { statement: NubankStatement };

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const MONTH = MONTHS.join('|');
const DAY_MONTH = new RegExp(`^(\\d{2}) (${MONTH})$`);
const AMOUNT = /^[−-]?R\$ ?[\d.]+,\d{2}$/;
const PAYMENT_LINE = new RegExp(`^Pagamento em (\\d{2}) (${MONTH})$`);
const CARD_DIGITS = /^•+ ?\d{4}$/;

export const dayAfter = (date: string) => new Date(Date.parse(date + 'T12:00:00Z') + 86_400_000).getUTCDate();
const pad = (n: number) => String(n).padStart(2, '0');

const toCells = (items: PdfTextItem[]) =>
    toLines(items).map((line) => line.items.map((item) => item.text.normalize('NFC').trim()));

const dueDateOf = (lines: string[][]) =>
    lines.map((cells) => new RegExp(`FATURA (\\d{2}) (${MONTH}) (\\d{4})`).exec(cells.join(' '))).find(Boolean);

/** Whether this is Nubank's own layout; its invoices keep their own reader, and with it the ids already imported. */
export function isNubankInvoice(items: PdfTextItem[]) {
    const lines = toCells(items);
    return Boolean(dueDateOf(lines)) && lines.some((cells) => cells[0] === 'TRANSAÇÕES');
}

/**
 * Reads the text of a Nubank credit card invoice PDF into import rows for one
 * card and invoice period. Only lines of the TRANSAÇÕES section that start with
 * a date ("27 OUT") and end with an amount are read; notes such as currency
 * conversions are ignored. Payments of the previous invoice come from that
 * section or from the "Pagamentos" list ("Pagamento em 28 OUT"), whichever the
 * layout uses. Dates carry no year: it comes from the invoice due date.
 */
export function parseNubankInvoicePdf(
    items: PdfTextItem[],
    target: { period: string; closingDay: number },
): ParsedNubankPdf {
    const lines = toCells(items);
    const text = lines.map((cells) => cells.join(' '));
    const due = dueDateOf(lines);
    if (!due || !lines.some((cells) => cells[0] === 'TRANSAÇÕES'))
        throw new InvoiceFileError('Este PDF não parece uma fatura do cartão Nubank.');
    const dueYear = Number(due[3]);
    const dueMonth = MONTHS.indexOf(due[2]) + 1;
    const dateOf = (day: string, month: string) => {
        const m = MONTHS.indexOf(month) + 1;
        return `${m > dueMonth ? dueYear - 1 : dueYear}-${pad(m)}-${day}`;
    };

    const cycleMatch = text
        .map((line) => new RegExp(`\\bDE (\\d{2}) (${MONTH}) A (\\d{2}) (${MONTH})\\b`).exec(line))
        .find(Boolean);
    // "Total a pagar" also heads the installment simulation (one value per option);
    // the invoice summary line has the label and a single amount.
    const totalLine = lines.find(
        (cells) => cells.length === 2 && cells[0] === 'Total a pagar' && AMOUNT.test(cells[1]),
    );

    const collector = createRowCollector(target);
    const charges: Parameters<typeof collector.add>[] = [];
    const listedPayments: Parameters<typeof collector.add>[] = [];
    let readTotal = BigInt(0);
    let inTransactions = false;
    lines.forEach((cells, index) => {
        if (cells[0] === 'TRANSAÇÕES') inTransactions = true;
        else if (cells[0] === 'Pagamentos') inTransactions = false;
        const line = index + 1;
        if (!inTransactions) {
            const payment = PAYMENT_LINE.exec(cells.at(-2) ?? '');
            const cents = payment && AMOUNT.test(cells.at(-1)!) ? parseAmount(cells.at(-1)!) : null;
            if (payment && cents !== null)
                listedPayments.push([line, dateOf(payment[1], payment[2]), cells.at(-2)!, cents]);
            return;
        }
        const date = DAY_MONTH.exec(cells[0] ?? '');
        if (!date) {
            // "USD 20.00", below the purchase.
            const last = charges.at(-1);
            if (last && line - last[0] <= 2) last[5] ??= foreignAmountIn(cells.join(' '));
            return;
        }
        const description = cells
            .slice(1, -1)
            .filter((cell) => !CARD_DIGITS.test(cell))
            .join(' ');
        const cents = AMOUNT.test(cells.at(-1) ?? '') ? parseAmount(cells.at(-1)!) : null;
        if (!description || cents === null) {
            collector.skip(line, description, 'Linha da fatura sem descrição ou valor.');
            return;
        }
        if (!isInvoicePayment(description, cents)) readTotal += cents;
        charges.push([line, dateOf(date[1], date[2]), description, cents]);
    });
    charges.forEach((charge) => collector.add(...charge));
    // A layout that lists payments among the purchases may repeat them in the list.
    if (!charges.some(([, , description, cents]) => isInvoicePayment(description, cents)))
        listedPayments.forEach((payment) => collector.add(...payment));
    const cycle = cycleMatch
        ? { from: dateOf(cycleMatch[1], cycleMatch[2]), to: dateOf(cycleMatch[3], cycleMatch[4]) }
        : null;

    return {
        ...collector.result(),
        cards: cardEndings(text),
        statement: {
            dueDate: `${dueYear}-${pad(dueMonth)}-${due[1]}`,
            cycle,
            totalInCents: totalLine ? String(parseAmount(totalLine.at(-1)!)) : null,
            readTotalInCents: readTotal.toString(),
            suggestedClosingDay:
                cycle && suggestClosingDay(charges, target, [Number(cycle.from.slice(8)), dayAfter(cycle.to)]),
        },
    };
}
