import {
    createRowCollector,
    InvoiceFileError,
    isInvoicePayment,
    parseAmount,
    type ParsedInvoice,
} from './invoice-rows';

/** A piece of text on a PDF page; `y` grows upwards (PDF user space). */
export type PdfTextItem = { page: number; x: number; y: number; text: string };

export type NubankStatement = {
    /** Due date printed on the invoice (YYYY-MM-DD). */
    dueDate: string;
    /** Billing cycle printed on the invoice, e.g. { from: '2026-10-27', to: '2026-11-26' }. */
    cycle: { from: string; to: string } | null;
    /** "Total a pagar" printed on the invoice, in cents. */
    totalInCents: string | null;
    /**
     * Charges minus credits found in the transactions, without payments of the
     * previous invoice; equals the total when every line was read.
     */
    readTotalInCents: string;
    /** A closing day that fits these purchases in the invoice when the card's own does not; null if it does. */
    suggestedClosingDay: number | null;
};
export type ParsedNubankPdf = ParsedInvoice & { statement: NubankStatement };

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const MONTH = MONTHS.join('|');
const DAY_MONTH = new RegExp(`^(\\d{2}) (${MONTH})$`);
const AMOUNT = /^[−-]?R\$ ?[\d.]+,\d{2}$/;
const PAYMENT_LINE = new RegExp(`^Pagamento em (\\d{2}) (${MONTH})$`);
const CARD_DIGITS = /^•+ ?\d{4}$/;
// Items whose baselines differ by up to this much are on the same line: the
// date column sits about one point above the rest of its row.
const SAME_LINE = 3;

const pad = (n: number) => String(n).padStart(2, '0');

/** Groups positioned text into lines, top to bottom, cells left to right. */
function toLines(items: PdfTextItem[]) {
    const lines: { page: number; y: number; cells: PdfTextItem[] }[] = [];
    const sorted = items.filter((item) => item.text.trim()).sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    for (const item of sorted) {
        const line = lines.find((l) => l.page === item.page && Math.abs(l.y - item.y) <= SAME_LINE);
        if (line) line.cells.push(item);
        else lines.push({ page: item.page, y: item.y, cells: [item] });
    }
    return lines.map((line) => line.cells.sort((a, b) => a.x - b.x).map((cell) => cell.text.normalize('NFC').trim()));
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
    const lines = toLines(items);
    const text = lines.map((cells) => cells.join(' '));
    const due = text.map((line) => new RegExp(`FATURA (\\d{2}) (${MONTH}) (\\d{4})`).exec(line)).find(Boolean);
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
        if (!date) return;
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
        statement: {
            dueDate: `${dueYear}-${pad(dueMonth)}-${due[1]}`,
            cycle,
            totalInCents: totalLine ? String(parseAmount(totalLine.at(-1)!)) : null,
            readTotalInCents: readTotal.toString(),
            suggestedClosingDay: cycle && suggestClosingDay(charges, target, cycle),
        },
    };
}

/**
 * Nubank moves the closing date a day or two from month to month, so a card day
 * that differs from the printed cycle is not wrong by itself: what matters is
 * whether the purchases fall in the invoice. Another day is suggested (the one
 * this cycle or the next starts on) only when it fixes most of those that do not.
 */
function suggestClosingDay(
    charges: Parameters<ReturnType<typeof createRowCollector>['add']>[],
    target: { period: string; closingDay: number },
    cycle: { from: string; to: string },
) {
    const outsideWith = (closingDay: number) => {
        const collector = createRowCollector({ period: target.period, closingDay });
        charges.forEach((charge) => collector.add(...charge));
        return collector.result().rows.filter((row) => row.outsidePeriod).length;
    };
    const nextStart = new Date(Date.parse(cycle.to + 'T12:00:00Z') + 86_400_000).getUTCDate();
    const [best] = [Number(cycle.from.slice(8)), nextStart]
        .map((day) => ({ day, outside: outsideWith(day) }))
        .sort((a, b) => a.outside - b.outside);
    return best.outside * 2 < outsideWith(target.closingDay) ? best.day : null;
}
