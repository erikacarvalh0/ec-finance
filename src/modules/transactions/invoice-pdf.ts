import {
    cardEndings,
    describe,
    foreignAmountIn,
    isSummary,
    monthInFileName,
    monthNumber,
    parsePrintedDate,
    plain,
    resolveDate,
    signed,
    splitInstallment,
    type Installment,
    type PrintedDate,
} from './invoice-fields';
import {
    createRowCollector,
    InvoiceFileError,
    parseAmount,
    suggestClosingDay,
    sumRows,
    type InvoiceStatement,
    type ParsedInvoice,
} from './invoice-rows';
import { toWordLines, type PdfTextItem, type Word, type WordLine } from './pdf-lines';

/** "1.234,56", "R$1.234,56", "-R$ 1.234,56", "80,00-", "80,00C". Exchange rates (5,3676) are not amounts. */
const AMOUNT = /^([-−–+]?)(R\$)?([-−–+]?)((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})([-−–]|[CD])?$/;
/** What may come in pieces before an amount. */
const BEFORE_AMOUNT = /^([-−–+]?(R\$|US\$)|[-−–+])$/;
const MINUS = /[-−–]/;
/** Lists on one page are at least this far apart. */
const COLUMN_GAP = 100;
const COLUMN_SLACK = 12;
/** A sign is next to its amount. */
const SIGN_GAP = 15;

/** A date starting at the word `at`: "05/11", "05/11/26", "05 NOV", "05 de nov. 2026"; a time may follow it. */
function dateAt(words: readonly Word[], at: number): { date: PrintedDate; next: number } | null {
    const text = (from: number, count: number) =>
        words
            .slice(from, from + count)
            .map((word) => word.text)
            .join(' ');
    let date: PrintedDate | null = null;
    let next = at + 1;
    // Porto Seguro cuts the year short ("27/11/2"): it is a date without one.
    if (/^\d{2}[/.-]/.test(words[at].text))
        date = parsePrintedDate(words[at].text.replace(/^(\d{2}\/\d{2})\/\d$/, '$1'));
    else if (/^\d{1,2}$/.test(words[at].text)) {
        const de = words[at + 1]?.text.toLowerCase() === 'de' ? 1 : 0;
        const month = monthNumber(words[at + 1 + de]?.text ?? '');
        if (month) {
            next = at + 2 + de;
            const year = /^(?:de )?(\d{4})\b/.exec(text(next, 2));
            if (year) next += year[0].startsWith('de') ? 2 : 1;
            date = parsePrintedDate(`${words[at].text}/${String(month).padStart(2, '0')}${year ? `/${year[1]}` : ''}`);
        }
    }
    if (!date) return null;
    if (/^\d{2}:\d{2}(:\d{2})?$/.test(words[next]?.text ?? '')) next++;
    return { date, next };
}

type Amount = { cents: bigint; right: number; first: number; minus: 'none' | 'minus' | 'loose' };

/** The amounts among `words`, with their sign. A minus apart from the amount may be just a separator (Banco Inter). */
function amountsIn(words: readonly Word[]): Amount[] {
    return words.flatMap((word, at) => {
        const match = AMOUNT.exec(word.text);
        if (!match) return [];
        let first = at;
        // Further away, a minus is the end of the description or a separator between columns.
        while (
            first > 0 &&
            BEFORE_AMOUNT.test(words[first - 1].text) &&
            words[first].x - words[first - 1].right < SIGN_GAP
        )
            first--;
        const before = words.slice(first, at).map((item) => item.text);
        const after = words[at + 1];
        const suffix = after && after.x - word.right < 6 && /^([-−–]|[CD])$/.test(after.text) ? after.text : '';
        const end = match[5] ?? suffix;
        const marks = before.join('') + match[1] + match[3];
        const credit = marks.includes('+') || end === 'C' || MINUS.test(end) || MINUS.test(match[1] + match[3]);
        const minus =
            credit || before.some((text) => text.length > 1 && MINUS.test(text))
                ? 'minus'
                : before.some((text) => MINUS.test(text))
                  ? 'loose'
                  : 'none';
        return [{ cents: parseAmount(match[4])!, right: word.right, first, minus }];
    });
}

const textOf = (words: readonly Word[]) => words.map((word) => word.text).join(' ');
const hasWords = (text: string) => /\p{L}{2}/u.test(text);

/** Whether a charge starts at `at`: a date, a description and, further on, an amount. */
function startsCharge(words: readonly Word[], at: number) {
    const start = dateAt(words, at);
    if (!start) return false;
    const rest = words.slice(start.next);
    const [amount] = amountsIn(rest);
    if (!amount) return false;
    const description = textOf(rest.slice(0, amount.first));
    // "28/04 a 28/05" is a period.
    return hasWords(description) && !/^(a|à|e|ate|até)\s/i.test(description);
}

/** Where the lists of charges of a page start: one, or two side by side. */
function columnsOf(lines: readonly WordLine[]) {
    const starts: { x: number; count: number }[] = [];
    for (const { words } of lines) {
        let seen = false;
        words.forEach((word, at) => {
            if (!/^\d/.test(word.text)) return;
            const previous = words[at - 1]?.text ?? '';
            const before = /^\d$/.test(previous) ? (words[at - 2]?.text ?? '') : previous;
            // After another charge, only past its amount: "LOJA 02/05 CIDADE" is an installment.
            if (seen && !AMOUNT.test(before) && !/^([-−–]|[CD])$/.test(before)) return;
            if (!startsCharge(words, at)) return;
            seen = true;
            const near = starts.find((start) => Math.abs(start.x - word.x) <= COLUMN_SLACK / 2);
            if (near) near.count++;
            else starts.push({ x: word.x, count: 1 });
        });
    }
    const columns: number[] = [];
    for (const { x } of starts.sort((a, b) => b.count - a.count || a.x - b.x))
        if (columns.every((column) => Math.abs(column - x) >= COLUMN_GAP)) columns.push(x);
    return columns.sort((a, b) => a - b);
}

const NEXT_INVOICES = /(proxim[ao]s? (faturas?|lancamentos|meses)|demais faturas|futur[ao]s|a vencer)/;
const SECTION =
    /^(lancamentos|transacoes|movimentacoes|despesas|compras|detalhamento|historico|parcelamentos|pagamentos?|creditos)\b/;
/** The tax on purchases abroad comes on a line of its own, without a date. */
const UNDATED_TAX = /^(repasse de iof|iof (despesas?|compras?|transac\S+) (no |do |em )?(exterior|internaciona\S+))/;

type Charge = {
    line: number;
    column: number;
    date: PrintedDate | null;
    text: string;
    amounts: Amount[];
    /** The purchase in its own currency, on its line or just below it. */
    foreign?: string;
    upcoming: boolean;
};

/** Every charge printed, list by list. `upcoming` ones belong to the next invoices. */
function readCharges(lines: readonly WordLine[]) {
    const charges: Charge[] = [];
    let upcoming = false;
    const pages = new Map<number, { line: WordLine; number: number }[]>();
    lines.forEach((line, index) => {
        const page = pages.get(line.page) ?? [];
        page.push({ line, number: index + 1 });
        pages.set(line.page, page);
    });
    for (const page of pages.values()) {
        const columns = columnsOf(page.map(({ line }) => line));
        columns.forEach((column, index) => {
            const end = (columns[index + 1] ?? Infinity) - COLUMN_SLACK;
            for (const { line, number } of page) {
                const words = line.words.filter(
                    (word) => word.x < end && (index === 0 || word.x >= column - COLUMN_SLACK),
                );
                // A marker may come before the date, and an installment after it: the charge starts at the column.
                const at = words.findIndex(
                    (word, index) => Math.abs(word.x - column) <= COLUMN_SLACK && startsCharge(words, index),
                );
                if (at >= 0) {
                    const { date, next } = dateAt(words, at)!;
                    const rest = words.slice(next);
                    const amounts = amountsIn(rest);
                    const text = textOf(rest.slice(0, amounts[0].first));
                    charges.push({
                        line: number,
                        column,
                        date,
                        text,
                        amounts,
                        upcoming,
                        foreign: foreignAmountIn(textOf(rest)),
                    });
                    continue;
                }
                // Headings and continuations start with the list; the rest is a side panel.
                if (!words.length || words[0].x > column + COLUMN_GAP) continue;
                const text = textOf(words);
                const heading = plain(text);
                const last = charges.at(-1);
                if (NEXT_INVOICES.test(heading)) upcoming = true;
                else if (SECTION.test(heading)) upcoming = false;
                else if (UNDATED_TAX.test(heading)) {
                    const amounts = amountsIn(words);
                    if (amounts.length)
                        charges.push({
                            line: number,
                            column,
                            date: last?.date ?? null,
                            text: textOf(words.slice(0, amounts[0].first)).replace(/ em$/, ''),
                            amounts,
                            upcoming,
                        });
                } else if (last && /^\(?parcela \d/.test(heading) && !amountsIn(words).length) last.text += ` ${text}`;
                else if (last && number - last.line <= 2) last.foreign ??= foreignAmountIn(text);
            }
        });
    }
    return charges;
}

/**
 * Charges abroad print more than one amount (dollars, reais) and some lists
 * have a panel beside them: the amounts in reais are the ones aligned on every
 * line. Positions are compared from the start of each list.
 */
function pickAmounts(charges: readonly Charge[]) {
    const edges: { offset: number; count: number }[] = [];
    for (const { column, amounts } of charges)
        for (const { cents, right } of amounts) {
            if (cents === BigInt(0)) continue;
            const offset = right - column;
            const near = edges.find((edge) => Math.abs(edge.offset - offset) <= 4);
            if (near) near.count++;
            else edges.push({ offset, count: 1 });
        }
    const [edge] = edges.sort((a, b) => b.count - a.count);
    const distance = (column: number, amount: Amount) => Math.abs(amount.right - column - (edge?.offset ?? 0));
    return charges.map(
        ({ column, amounts }) => [...amounts].sort((a, b) => distance(column, a) - distance(column, b))[0],
    );
}

const amountBelow = 45;
/** Finds `label` and what `read` takes from the words after it on the line, or else from those just below it. */
function besideLabel<T>(
    lines: readonly WordLine[],
    label: RegExp,
    read: (words: readonly Word[], at: number) => T | null,
): T[] {
    const found: T[] = [];
    const scan = (words: readonly Word[], from: number) => {
        for (let at = from; at < words.length; at++) {
            const value = read(words, at);
            if (value !== null) return { value, at };
        }
        return null;
    };
    lines.forEach(({ page, y, words }, index) => {
        for (let first = 0; first < words.length; first++) {
            const match = label.exec(plain(textOf(words.slice(first, first + 8))));
            if (!match || match.index !== 0) continue;
            const last = first + match[0].trim().split(' ').length - 1;
            const beside = scan(words, last + 1);
            if (beside && words[beside.at].x - words[last].right < 260) {
                found.push(beside.value);
                break;
            }
            for (const below of lines.slice(index + 1)) {
                if (below.page !== page || y - below.y > amountBelow) break;
                const under = below.words.filter(
                    (word) => word.right >= words[first].x - 20 && word.x <= words[last].right + 40,
                );
                const value = scan(under, 0);
                if (value) {
                    found.push(value.value);
                    break;
                }
            }
            break;
        }
    });
    return found;
}

const NOT_THIS_INVOICE = '(?! (anterior|passada|minim|parcelad))';
/** What the invoice asks to be paid. */
const TOTAL = new RegExp(
    `^(total d(a|esta)( sua)? fatura( atual)?|saldo desta fatura|total a pagar|valor( total)? d(a|esta)( sua)? fatura|valor a pagar)${NOT_THIS_INVOICE}`,
);
/** Other sums that equal the charges when there is a balance from before; only used to confirm them. */
const CHARGES_TOTAL =
    /^(total( geral)? (dos |de )?lancamentos( atuais)?|lancamentos atuais|total de (compras|despesas)|valor do documento|valor total)/;

const readAmount = (words: readonly Word[], at: number) => {
    const match = AMOUNT.exec(words[at].text);
    return match ? parseAmount(match[4]) : null;
};
const readFullDate = (words: readonly Word[], at: number) => {
    const found = dateAt(words, at);
    return found?.date.year ? resolveDate(found.date, 1, '') : null;
};

/**
 * Reads the text of a credit card invoice PDF, whatever the bank: a charge is a
 * line with a date, a description and an amount, in one list or in two side by
 * side. Lists of the next invoices are left out. The year comes from the due or
 * closing date printed, and the sum is checked against the printed total.
 */
export function parseInvoicePdf(
    items: PdfTextItem[],
    target: { period: string; closingDay: number },
    fileName = '',
): ParsedInvoice & { statement: InvoiceStatement } {
    const lines = toWordLines(items);
    const unreadable = new InvoiceFileError(
        'Não encontrei os lançamentos neste PDF. Confira se é a fatura completa do cartão; se o banco oferecer, tente o arquivo em CSV, Excel ou OFX.',
    );
    if (!lines.some(({ words }) => /fatura|cartao/.test(plain(textOf(words))))) throw unreadable;

    const printed = readCharges(lines);
    const picked = pickAmounts(printed);
    const separator = picked.filter((amount) => amount.minus === 'loose').length * 2 > picked.length;

    const [due] = besideLabel(lines, /^(data de )?(vencimento|vence em)\b/, readFullDate);
    const [closing] = besideLabel(
        lines,
        /^(data d[eo] )?(fechamento( da fatura)?|emissao|(transacoes|compras) feitas ate)\b/,
        readFullDate,
    );
    const lastMonth = (due ?? closing)?.slice(0, 7) ?? monthInFileName(fileName) ?? target.period;

    type Line = { charge: Parameters<ReturnType<typeof createRowCollector>['add']>; upcoming: boolean };
    const skipped: [number, string][] = [];
    const read = printed.flatMap(({ line, date: day, text, upcoming, foreign }, index): Line[] => {
        const { cents: value, minus } = picked[index];
        // "LOJA USD 20,00 Cotação R$ 5,36": the purchase in its own currency.
        const { store, installment } = splitInstallment(
            text
                .slice(0, 500)
                .replace(/[•*xX]{4} ?\d{4}\b/g, ' ')
                .replace(/(\s[A-Z]{2})?\s(USD|EUR|GBP|US\$)(\s.*)?$/, ''),
        );
        if (!hasWords(store) || isSummary(store)) return [];
        const date = day ? resolveDate(day, installmentNumber(installment), lastMonth) : (closing ?? due ?? null);
        const description = describe(store, installment);
        if (!date) {
            skipped.push([line, description]);
            return [];
        }
        const negative = minus === 'minus' || (minus === 'loose' && !separator);
        return [
            {
                charge: [line, date, description, signed(description, negative ? -value : value), undefined, foreign],
                upcoming,
            },
        ];
    });

    const collect = (entries: readonly Line[]) => {
        const collector = createRowCollector({ ...target, source: 'fatura' });
        skipped.forEach(([line, description]) =>
            collector.skip(line, description, 'Linha da fatura com data inválida.'),
        );
        entries.forEach(({ charge }) => collector.add(...charge));
        return collector.result();
    };
    const totals = besideLabel(lines, TOTAL, readAmount).filter((cents) => cents > BigInt(0));
    const confirms = new Set([...totals, ...besideLabel(lines, CHARGES_TOTAL, readAmount)].map(String));
    const current = read.filter(({ upcoming }) => !upcoming);
    // A heading may be misread: when only the whole list adds up to the total, it is all this invoice.
    const options = [current, read].map((entries) => ({ entries, invoice: collect(entries) }));
    const { entries, invoice } =
        options.find((option) => option.entries.length && confirms.has(sumRows(option.invoice.rows))) ??
        options[current.length ? 0 : 1];
    if (invoice.rows.length === 0 && invoice.payments.length === 0) throw unreadable;

    const readTotal = sumRows(invoice.rows);
    const day = closing ? Number(closing.slice(8)) : null;
    return {
        ...invoice,
        cards: cardEndings(lines.map(({ words }) => textOf(words))),
        statement: {
            totalInCents: confirms.has(readTotal) ? readTotal : (totals[0]?.toString() ?? null),
            readTotalInCents: readTotal,
            suggestedClosingDay: day
                ? suggestClosingDay(
                      entries.map(({ charge }) => charge),
                      target,
                      [day, (day % 31) + 1],
                  )
                : null,
        },
    };
}

const installmentNumber = (installment: Installment | null) => installment?.number ?? 1;
