import { getInvoicePeriod } from '@/modules/cards/invoice';

/** One charge ready for `/api/transactions/import-preview`. */
export type ImportRow = {
    providerTransactionId: string;
    description: string;
    amountInCents: string;
    occurredAt: string;
    /** Purchase date as printed in the file (YYYY-MM-DD). */
    date: string;
    /** The charge does not fall in the invoice being imported. */
    outsidePeriod: boolean;
};
export type SkippedRow = { line: number; description: string; reason: string };
export type ParsedInvoice = { rows: ImportRow[]; skipped: SkippedRow[] };

export class InvoiceFileError extends Error {}

const MAX_ROWS = 500;
const COLUMNS = {
    date: ['date', 'data'],
    title: ['title', 'titulo', 'título', 'descricao', 'descrição', 'lancamento', 'lançamento'],
    amount: ['amount', 'valor'],
};

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, CRLF, `,` or `;` separators. */
export function parseCsv(text: string): string[][] {
    const source = text.replace(/^﻿/, '');
    const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
    const separator = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        if (quoted) {
            if (char === '"' && source[i + 1] === '"') {
                field += '"';
                i++;
            } else if (char === '"') quoted = false;
            else field += char;
        } else if (char === '"' && field === '')
            quoted = true; // only at the start of a field
        else if (char === separator) {
            row.push(field);
            field = '';
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && source[i + 1] === '\n') i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else field += char;
    }
    if (field !== '' || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseDate(value: string): string | null {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
    const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : br ? [br[3], br[2], br[1]] : [];
    if (!year) return null;
    const date = new Date(`${year}-${month}-${day}T12:00:00Z`);
    return date.getUTCDate() === Number(day) && date.getUTCMonth() + 1 === Number(month)
        ? `${year}-${month}-${day}`
        : null;
}

/** "123.45", "-1234.5", "1.234,56" or "R$ 12,00" → signed cents. */
function parseAmount(value: string): bigint | null {
    let text = value.trim().replace(/^R\$\s*/, '');
    const negative = /^-/.test(text) || /^\(.*\)$/.test(text);
    text = text.replace(/^[-(]|\)$/g, '').trim();
    if (/,\d{1,2}$/.test(text)) text = text.replace(/\./g, '').replace(',', '.');
    else text = text.replace(/,/g, '');
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!match) return null;
    const cents = BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? '').padEnd(2, '0'));
    return negative ? -cents : cents;
}

function shiftMonths(date: string, months: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const target = new Date(Date.UTC(year, month - 1 + months, 1));
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(day, last));
    return target.toISOString().slice(0, 10);
}

const periodOf = (date: string, closingDay: number) => getInvoicePeriod(new Date(date + 'T12:00:00Z'), closingDay);

/**
 * Reads a Nubank credit card invoice exported as CSV (`date,title,amount`, with or
 * without `category`) into import rows for one card and invoice period.
 *
 * - Payments and credits (negative or zero amounts) are skipped and listed.
 * - "Parcela n/m" lines dated on the original purchase are moved n−1 months when
 *   that puts them in the invoice being imported.
 * - The file has no ids, so each row gets a deterministic one from its date,
 *   amount and title (plus a counter for identical rows): importing the same
 *   file twice is recognized as duplicates.
 */
export function parseNubankInvoiceCsv(
    text: string,
    { period, closingDay }: { period: string; closingDay: number },
): ParsedInvoice {
    const [header, ...lines] = parseCsv(text);
    if (!header) throw new InvoiceFileError('O arquivo está vazio.');
    const names = header.map((name) => name.trim().toLowerCase());
    const index = (aliases: string[]) => names.findIndex((name) => aliases.includes(name));
    const [dateAt, titleAt, amountAt] = [index(COLUMNS.date), index(COLUMNS.title), index(COLUMNS.amount)];
    if (dateAt < 0 || titleAt < 0 || amountAt < 0)
        throw new InvoiceFileError(
            'Não reconheci as colunas. O CSV do Nubank tem as colunas date, title e amount na primeira linha.',
        );
    if (lines.length > MAX_ROWS)
        throw new InvoiceFileError(`O arquivo tem ${lines.length} linhas; o limite é ${MAX_ROWS} por importação.`);

    const rows: ImportRow[] = [];
    const skipped: SkippedRow[] = [];
    const seen = new Map<string, number>();
    lines.forEach((cells, i) => {
        const line = i + 2;
        const description = (cells[titleAt] ?? '').trim().replace(/\s+/g, ' ');
        const date = parseDate(cells[dateAt] ?? '');
        const cents = parseAmount(cells[amountAt] ?? '');
        if (!description || !date || cents === null) {
            skipped.push({
                line,
                description: description || '—',
                reason: 'Linha inválida: data, descrição ou valor.',
            });
            return;
        }
        if (cents <= BigInt(0)) {
            skipped.push({ line, description, reason: 'Pagamento ou crédito (valor negativo).' });
            return;
        }
        let occurred = date;
        const installment = /parcela\s+(\d+)\s*\/\s*(\d+)/i.exec(description);
        if (installment && periodOf(date, closingDay) !== period) {
            const shifted = shiftMonths(date, Number(installment[1]) - 1);
            if (periodOf(shifted, closingDay) === period) occurred = shifted;
        }
        const base = `nubank-csv:${date}:${cents}:${description.toLowerCase()}`;
        const count = (seen.get(base) ?? 0) + 1;
        seen.set(base, count);
        rows.push({
            providerTransactionId: (count > 1 ? `${base}#${count}` : base).slice(0, 255),
            description: description.slice(0, 255),
            amountInCents: cents.toString(),
            occurredAt: `${occurred}T12:00:00-03:00`,
            date,
            outsidePeriod: periodOf(occurred, closingDay) !== period,
        });
    });
    return { rows, skipped };
}
