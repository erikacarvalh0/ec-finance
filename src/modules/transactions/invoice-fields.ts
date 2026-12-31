import { monthOffset, parseAmount, shiftMonths } from './invoice-rows';

/** The pieces of an invoice line, in the ways Brazilian banks print them. */

export const plain = (text: string) =>
    text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** A date as printed: most invoices leave the year out. */
export type PrintedDate = { day: number; month: number; year: number | null };

const MONTH_NAMES = [
    'janeiro',
    'fevereiro',
    'marco',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
];
/** "out", "OUT.", "outubro" → 10. */
export function monthNumber(word: string) {
    const name = plain(word).replace(/\.$/, '');
    return MONTH_NAMES.findIndex((month) => name === month || name === month.slice(0, 3)) + 1;
}

const printed = (day: string, month: number, year?: string): PrintedDate | null =>
    Number(day) >= 1 && Number(day) <= 31 && month >= 1 && month <= 12
        ? { day: Number(day), month, year: year ? Number(year.length === 2 ? `20${year}` : year) : null }
        : null;

/** "2026-11-05", "05/11/2026", "05/11/26", "05/11", "05/nov", "05 NOV", "05 de nov. de 2026". */
export function parsePrintedDate(value: string): PrintedDate | null {
    const text = value.trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+Z?)?$/.exec(text);
    if (iso) return printed(iso[3], Number(iso[2]), iso[1]);
    const numeric =
        /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?$/.exec(text) ?? /^(\d{2})[-.](\d{2})[-.](\d{4})$/.exec(text);
    if (numeric) return printed(numeric[1], Number(numeric[2]), numeric[3]);
    const named = /^(\d{1,2})(?:\/| de | )([^\W\d]{3,9}\.?)(?:(?: de | |\/)(\d{4}|\d{2}))?$/i.exec(plain(text));
    return named ? printed(named[1], monthNumber(named[2]), named[3]) : null;
}

const iso = (year: number, { day, month }: PrintedDate) => {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const parsed = new Date(`${date}T12:00:00Z`);
    // 31/02 never exists, and 29/02 only in some years.
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
};

/**
 * The full date (YYYY-MM-DD) of a line of the invoice of `lastMonth` (YYYY-MM).
 * Without a year, it is the latest one that does not put the line after that
 * month. Installments usually carry the date of the purchase, so what counts
 * for them is the month they are charged in; some banks print that month instead.
 */
export function resolveDate(date: PrintedDate, installment: number, lastMonth: string): string | null {
    if (date.year) return iso(date.year, date);
    const last = Number(lastMonth.slice(0, 4));
    const years = Array.from({ length: 9 }, (_, index) => iso(last - index, date)).filter((item) => item !== null);
    if (installment > 1) {
        const purchase = years.find((item) => {
            const late = monthOffset(shiftMonths(item, installment - 1).slice(0, 7), lastMonth);
            return late >= 0 && late <= 2;
        });
        if (purchase) return purchase;
    }
    return years.find((item) => item.slice(0, 7) <= lastMonth) ?? null;
}

/** The YYYY-MM of a date in a file name ("Fatura_2026-11-10.csv"), as banks name their downloads. */
export const monthInFileName = (name: string) => /(20\d{2}-(?:0[1-9]|1[0-2]))-[0-3]\d/.exec(name)?.[1];

export type Installment = { number: number; total: number | null };

const INSTALLMENTS = [
    // "LOJA - Parcela 3/10", "LOJA (Parcela 03 de 10)", "LOJAPARC03/10"
    /\s*[-–(]?\s*parc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\)?/i,
    /\s*\((\d{1,2})\/(\d{1,2})\)/,
    // "LOJA 03/10 CIDADE", "LOJA03/10"
    /\s*(?<![\d/])(\d{2})\/(\d{2})(?![\d/])/,
    /\s+(?:-\s*)?(\d{1,2})\/(\d{1,2})$/,
    // Porto Seguro: "LOJA PA/04", without how many there are.
    /\s+PA\/(\d{1,2})(?!\S)/,
];

/** The installment in a description, and the description without it. */
export function splitInstallment(printed: string): { store: string; installment: Installment | null } {
    const text = printed.replace(/\s+/g, ' ').trim();
    for (const pattern of INSTALLMENTS) {
        const match = pattern.exec(text);
        if (!match) continue;
        const [number, total] = [Number(match[1]), match[2] ? Number(match[2]) : null];
        if (number < 1 || (total !== null && (total < 2 || number > total))) continue;
        const store = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`;
        return { store: tidy(store), installment: { number, total } };
    }
    return { store: tidy(text), installment: null };
}

/** "2/5", "2 de 5" or "Parcela 2/5" in a column of its own; "Única" and "-" are none. */
export function parseInstallment(text: string): Installment | null {
    const match = /(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/i.exec(text);
    const [number, total] = [Number(match?.[1]), Number(match?.[2])];
    return match && total >= 2 && number >= 1 && number <= total ? { number, total } : null;
}

const tidy = (text: string) =>
    text
        .replace(/\s+/g, ' ')
        .replace(/^[\s|–-]+|[\s|–-]+$/g, '')
        .trim();

/**
 * The installment of an imported purchase ("6/12"), read from its description as
 * `describe` writes it: each installment is imported as a single charge of its own.
 */
export const importedInstallment = (description: string) =>
    / - parcela (\d+(?:\/\d+)?)$/i.exec(description.trim())?.[1] ?? null;

/** One way to write installments, the one the rest of the app reads ("Loja - Parcela 3/10"). */
export const describe = (store: string, installment: Installment | null) =>
    installment ? `${store} - Parcela ${installment.number}${installment.total ? `/${installment.total}` : ''}` : store;

/**
 * "PADARIA TESTE*Loja      SAO PAULO     BR" → the store, without its city and
 * country. Only for text in fixed-width columns that ends with the country.
 */
export function dropPlace(text: string) {
    const parts = text.trim().split(/\s{2,}/);
    if (parts.length < 2 || !/^[A-Z]{2}$/.test(parts.at(-1)!)) return text;
    parts.pop();
    const kept = parts.filter((part, index) => index > 0 && /^PA\/\d{1,2}$/.test(part));
    const rest = parts.filter((part) => !kept.includes(part));
    if (rest.length > 1) rest.pop();
    return [...rest, ...kept].join(' ');
}

/** Some banks print payments and refunds without a sign: the text tells them apart. */
export function signed(description: string, cents: bigint) {
    const text = plain(description);
    const credit =
        /^(pagamento|pagto|pgto)$/.test(text) ||
        /^(pagamento|pagto|pgto)\b.*\b(fatura|recebido|efetuado|on ?line|boleto|pontos|obrigado)\b/.test(text) ||
        /^(pag (boleto|fatura)|inclusao de pagamento|estorno)\b/.test(text);
    return credit && cents > BigInt(0) ? -cents : cents;
}

/** Summary lines that look like charges: totals, balances and limits. */
export const isSummary = (description: string) =>
    /^(\(?[=+-]\)?\s*)?(total$|subtotal|total (a|da|de|do|das|dos|desta|geral|para|em|parcelado|cartao|fatura|r\$)\b|saldo (anterior|atual|total|da|do|de|desta|em|fatura|devedor|financiado)\b|limite\b|vencimento\b|valor (total|da|do|a|minimo)\b|pagamento minimo\b|melhor (dia|data)\b|fechamento\b)/.test(
        plain(description),
    );

const CURRENCY = 'USD|US\\$|EUR|GBP|ARS|CLP|UYU|MXN|CAD|AUD|CHF';
/** "4,66 USD 5,36": the number before the currency is the purchase, and the one after it is the exchange rate. */
const FOREIGN = [
    new RegExp(`(?<![\\d.,])(?<value>\\d[\\d.,]{0,14}[.,]\\d{2}) (?<currency>${CURRENCY})(?![A-Za-z])`),
    new RegExp(`(?<![A-Za-z])(?<currency>${CURRENCY}) ?(?<value>\\d[\\d.,]{0,14}[.,]\\d{2})(?![\\d.,])`),
];

/** An amount in another currency, always written the same way: "USD 1.234,56". */
export function formatForeign(currency: string, value: string) {
    const cents = parseAmount(value);
    if (!cents) return undefined;
    const digits = String(abs(cents)).padStart(3, '0');
    const whole = digits.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.');
    return `${currency === 'US$' ? 'USD' : currency} ${whole},${digits.slice(-2)}`;
}
const abs = (cents: bigint) => (cents < BigInt(0) ? -cents : cents);

/** The amount in another currency printed in a text: "USD 20.00", "US USD 4,66 | Cotação R$ 5,36". */
export function foreignAmountIn(text: string) {
    const match = FOREIGN.map((pattern) => pattern.exec(text.slice(0, 500))).find(Boolean);
    return match ? formatForeign(match.groups!.currency, match.groups!.value) : undefined;
}

/** Last digits of the cards printed in some lines: "•••• 1111", "1111 XXXX XXXX 1111", "cartão (final 1111)". */
export function cardEndings(lines: readonly string[]) {
    const found = new Set<string>();
    for (const line of lines) {
        const text = plain(line.slice(0, 500));
        for (const [, ending] of text.matchAll(/[•*x]{4}[ -]?(\d{4})(?!\d)/g)) found.add(ending);
        for (const [, ending] of text.matchAll(/cartao[^\d]{0,20}\bfinal (\d{4})(?!\d)/g)) found.add(ending);
    }
    return [...found].slice(0, MAX_CARDS);
}
/** More cards than an invoice lists. */
export const MAX_CARDS = 20;
