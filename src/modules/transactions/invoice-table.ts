import {
    describe,
    dropPlace,
    formatForeign,
    isSummary,
    MAX_CARDS,
    monthInFileName,
    parseInstallment,
    parsePrintedDate,
    plain,
    resolveDate,
    signed,
    splitInstallment,
} from './invoice-fields';
import {
    createRowCollector,
    InvoiceFileError,
    isInvoicePayment,
    MAX_IMPORT_ROWS,
    parseAmount,
    sumRows,
    type InvoiceStatement,
    type ParsedInvoice,
} from './invoice-rows';

/** More columns than any invoice has; the rest of the line is left out. */
const MAX_COLUMNS = 50;

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, CRLF. */
export function parseCsv(text: string, separator: string): string[][] {
    const source = text.replace(/^﻿/, '');
    const rows: string[][] = [];
    let row: string[] = [];
    const push = (value: string) => {
        if (row.length < MAX_COLUMNS) row.push(value);
    };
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
            push(field);
            field = '';
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && source[i + 1] === '\n') i++;
            push(field);
            rows.push(row);
            row = [];
            field = '';
        } else field += char;
    }
    if (field !== '' || row.length) {
        push(field);
        rows.push(row);
    }
    return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

type Column =
    | 'date'
    | 'description'
    | 'amount'
    | 'credit'
    | 'debit'
    | 'total'
    | 'installment'
    | 'category'
    | 'kind'
    | 'card'
    | 'dollars';
type Columns = Partial<Record<Column, number>>;

const NAMES: Record<Exclude<Column, 'amount'>, RegExp> = {
    date: /^(date|data|dt|dia)$|^data (da |de |do )?(compra|lancamento|transacao|movimento)$/,
    description:
        /^(title|titulo|descricao|description|estabelecimento|historico|lancamento|memo|detalhes?|loja|local|descricao (da|do) (compra|lancamento))$/,
    credit: /^creditos?( \(?r\$\)?)?$/,
    debit: /^debitos?( \(?r\$\)?)?$/,
    total: /^total$/,
    installment: /^(parcelas?|installments?)$/,
    category: /^(categoria|category)$/,
    kind: /^tipo$/,
    card: /^(cartao|final( do cartao)?|numero do cartao|card)$/,
    dollars: /^(valor\b.*(us\$|usd|dolar).*|us\$)$/,
};

function findColumns(row: readonly string[]): Columns | null {
    const names = row.map(plain);
    const columns: Columns = {};
    for (const [column, pattern] of Object.entries(NAMES) as [Column, RegExp][]) {
        const at = names.findIndex((name) => pattern.test(name));
        if (at >= 0) columns[column] = at;
    }
    // Purchases abroad have a column in dollars and the exchange rate as well: only the one in reais counts.
    const amounts = names.flatMap((name, at) =>
        (/^(valor|amount|value)\b/.test(name) && !/us\$|usd|dolar|cotacao/.test(name)) || /^r\$$/.test(name)
            ? [{ name, at }]
            : [],
    );
    const amount = amounts.find(({ name }) => /r\$|brl|reais/.test(name)) ?? amounts[0];
    if (amount) columns.amount = amount.at;
    const hasAmount = columns.amount !== undefined || (columns.credit !== undefined && columns.debit !== undefined);
    // Porto Seguro leaves the headings of the date and the description empty.
    const named = columns.date !== undefined && columns.description !== undefined;
    return hasAmount && (named || columns.credit !== undefined) ? columns : null;
}

/** Excel keeps dates as days since 1899-12-30. */
function readDate(text: string) {
    const serial = /^(\d{5})(\.\d+)?$/.exec(text.trim());
    if (!serial) return parsePrintedDate(text);
    const date = new Date(Date.UTC(1899, 11, 30) + Number(serial[1]) * 86_400_000);
    return { day: date.getUTCDate(), month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

/** Fills in the columns without a heading: the one with dates, and the one with the most text. */
function guessColumns(columns: Columns, rows: readonly string[][]): Columns {
    if (columns.date !== undefined && columns.description !== undefined) return columns;
    const taken = new Set(Object.values(columns));
    const best = (score: (cell: string) => number) => {
        const free = Array.from({ length: Math.max(...rows.map((row) => row.length), 0) }, (_, at) => at).filter(
            (at) => !taken.has(at),
        );
        const [first] = free
            .map((at) => ({ at, score: rows.reduce((sum, row) => sum + score(row[at] ?? ''), 0) }))
            .sort((a, b) => b.score - a.score);
        if (!first?.score) return undefined;
        taken.add(first.at);
        return first.at;
    };
    const date = columns.date ?? best((cell) => (readDate(cell) ? 1 : 0));
    const description = columns.description ?? best((cell) => cell.replace(/[^\p{L}]/gu, '').length);
    return { ...columns, date, description };
}

const HEADER_WITHIN = 40;

/** Whether some line of the table names the columns of an invoice. */
export const hasInvoiceHeader = (rows: readonly string[][]) => rows.slice(0, HEADER_WITHIN).some(findColumns);

/**
 * Reads the tables of an invoice exported as CSV or spreadsheet, from any bank:
 * the columns are found by their headings, wherever they are (date, description
 * and the amount, or credit and debit; installment and category when there are).
 * Purchases come positive and credits negative, whichever way the file has them.
 */
export function parseInvoiceTable(
    tables: readonly string[][][],
    target: { period: string; closingDay: number },
    fileName = '',
): ParsedInvoice & { statement?: InvoiceStatement } {
    if (!tables.some((rows) => rows.length)) throw new InvoiceFileError('O arquivo está vazio.');
    const found = tables.flatMap((rows) => {
        const at = rows.slice(0, HEADER_WITHIN).findIndex(findColumns);
        return at < 0 ? [] : [{ header: rows[at], body: rows.slice(at + 1), first: at + 2 }];
    });
    if (found.length === 0)
        throw new InvoiceFileError(
            'Não reconheci as colunas. O arquivo precisa ter uma linha com os títulos, entre eles a data, a descrição e o valor.',
        );
    const size = found.reduce((sum, { body }) => sum + body.length, 0);
    if (size > MAX_IMPORT_ROWS)
        throw new InvoiceFileError(`O arquivo tem ${size} linhas; o limite é ${MAX_IMPORT_ROWS} por importação.`);

    // Nubank's export: its lines already have the app's format, and the ids of what was imported from it.
    const nubank = found.some(({ header }) => header.map(plain).includes('title'));
    const collector = createRowCollector({ ...target, source: nubank ? 'nubank' : 'fatura' });
    const lastMonth = monthInFileName(fileName) ?? target.period;
    const amount = (text?: string) => (text?.trim() ? parseAmount(text) : BigInt(0));
    const charges: {
        line: number;
        date: string;
        description: string;
        cents: bigint;
        category?: string;
        foreign?: string;
    }[] = [];
    const cards = new Set<string>();
    let total: bigint | null = null;

    for (const { header, body, first } of found) {
        const columns = guessColumns(findColumns(header)!, body);
        body.forEach((cells, index) => {
            const line = first + index;
            const cell = (column: Column) => cells[columns[column] ?? -1]?.trim() ?? '';
            if (findColumns(cells)) return; // the headings again, for another card
            const ending = /(?<!\d)\d{4}$/.exec(cell('card'))?.[0];
            if (ending && cards.size < MAX_CARDS) cards.add(ending);
            const raw = (cells[columns.description ?? -1] ?? '').slice(0, 500);
            if (!nubank && (plain(cell('date')) === 'total' || (!cell('date') && isSummary(raw)))) {
                const cents = amount(cell('total') || cell('amount'));
                if (cents !== null && cell('total')) total = (total ?? BigInt(0)) + cents;
                return;
            }
            // Card holders and other notes have neither a date nor an amount.
            if (!readDate(cell('date')) && !cell('amount') && !cell('credit') && !cell('debit')) return;
            const credit = amount(cell('credit'));
            const debit = amount(cell('debit'));
            const cents =
                columns.amount !== undefined
                    ? parseAmount(cell('amount'))
                    : credit === null || debit === null
                      ? null
                      : debit - credit;
            const split = nubank ? null : splitInstallment(dropPlace(raw));
            const installment = split
                ? (parseInstallment(cell('installment')) ?? split.installment ?? parseInstallment(cell('kind')))
                : null;
            const description = split ? describe(split.store, installment) : raw.trim();
            const printed = readDate(cell('date'));
            const date = printed && resolveDate(printed, installment?.number ?? 1, lastMonth);
            if (!(split ? split.store : description) || !date || cents === null) {
                collector.skip(line, description, 'Linha inválida: data, descrição ou valor.');
                return;
            }
            if (split && isSummary(split.store)) return;
            const category = cell('category');
            charges.push({
                line,
                date,
                description,
                cents,
                category: category === '-' ? '' : category,
                foreign: formatForeign('USD', cell('dollars')),
            });
        });
    }

    for (const { line, date, description, cents, category, foreign } of purchasesPositive(charges))
        collector.add(line, date, description, nubank ? cents : signed(description, cents), category, foreign);
    const invoice = collector.result();
    return {
        ...invoice,
        ...(cards.size ? { cards: [...cards] } : {}),
        ...(total === null
            ? {}
            : {
                  statement: {
                      totalInCents: String(total),
                      readTotalInCents: sumRows(invoice.rows),
                      suggestedClosingDay: null,
                  },
              }),
    };
}

/** Some files have the purchases as negative amounts, like a bank statement: turns them around. */
export function purchasesPositive<T extends { description: string; cents: bigint }>(charges: readonly T[]): T[] {
    const others = charges.filter(({ description, cents }) => !isInvoicePayment(description, -abs(cents)));
    const negative = others.filter(({ cents }) => cents < BigInt(0)).length;
    const inverted = negative > 1 && negative * 2 > others.length;
    return charges.map((charge) => (inverted ? { ...charge, cents: -charge.cents } : charge));
}
const abs = (cents: bigint) => (cents < BigInt(0) ? -cents : cents);
