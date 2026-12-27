import { getInvoicePeriod } from '@/modules/cards/invoice';
import { cleanStoreName } from './store-name';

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
    /** The category printed in the file, if any. */
    category?: string;
    /** A purchase abroad in its own currency ("USD 4,66"), when the file says so; only shown in the preview. */
    foreignAmount?: string;
};
export type SkippedRow = { line: number; description: string; reason: string };
/** A payment of an earlier invoice printed in the file (see cards/imported-payments.ts). */
export type ImportedPayment = {
    /** Stable across imports of the same file, so a payment is recorded once. */
    id: string;
    /** YYYY-MM-DD. */
    paidAt: string;
    /** Positive. */
    amountInCents: string;
};
/** How the lines read compare with what the file prints. */
export type InvoiceStatement = {
    /** The invoice total printed in the file, in cents. */
    totalInCents: string | null;
    /**
     * Charges minus credits found in the transactions, without payments of the
     * previous invoice; equals the total when every line was read.
     */
    readTotalInCents: string;
    /** A closing day that fits these purchases in the invoice when the card's own does not; null if it does. */
    suggestedClosingDay: number | null;
};
export type ParsedInvoice = {
    rows: ImportRow[];
    skipped: SkippedRow[];
    payments: ImportedPayment[];
    /** Last four digits of the cards printed in the file, to compare with the card being imported. */
    cards?: string[];
};

/** A file the readers cannot use; the message is shown to the user. */
export class InvoiceFileError extends Error {}

export const MAX_IMPORT_ROWS = 500;

/** The payment of an earlier invoice, listed among the purchases: not a purchase of this one. */
export const isInvoicePayment = (description: string, cents: bigint) =>
    cents < BigInt(0) &&
    /^(pagamento|pagto|pgto|pag (boleto|fatura)|inclus[aã]o de pagamento|d[eé]bito autom[aá]tico)(?![a-zà-ú])/i.test(
        description.trim(),
    ) &&
    // Points pay part of this invoice, not the previous one.
    !/pontos/i.test(description);

/** "123.45", "-1234.5", "1.234,56", "R$ 12,00", "−R$ 12,00", "R$ -12,00", "12,00-" or "(12,00)" → signed cents. */
export function parseAmount(value: string): bigint | null {
    const parts = /^(\(?)([-+]?)(?:R\$)?([-+]?)([\d.,]+)(-?)\)?$/.exec(value.replace(/[−–]/g, '-').replace(/\s+/g, ''));
    if (!parts) return null;
    const negative = [parts[1] === '(', parts[2] === '-', parts[3] === '-', parts[5] === '-'].some(Boolean);
    const text = /,\d{1,2}$/.test(parts[4])
        ? parts[4].replace(/\./g, '').replace(',', '.')
        : parts[4].replace(/,/g, '');
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!match) return null;
    const cents = BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? '').padEnd(2, '0'));
    return negative ? -cents : cents;
}

/** How many months `to` is after `from` (both YYYY-MM). */
export const monthOffset = (from: string, to: string) =>
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));

export function shiftMonths(date: string, months: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const target = new Date(Date.UTC(year, month - 1 + months, 1));
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(day, last));
    return target.toISOString().slice(0, 10);
}

const periodOf = (date: string, closingDay: number) => getInvoicePeriod(new Date(date + 'T12:00:00Z'), closingDay);

/**
 * Turns the lines a reader found into import rows for one card and invoice.
 *
 * - Refunds and other credits keep their negative amount (see cards/adjustments.ts).
 * - Invoice payments ("Pagamento…" with a negative amount) are not purchases:
 *   they come apart, in `payments`. Zero amounts are skipped and listed.
 * - "Parcela n/m" (or "Parcela n") lines dated on the original purchase are moved n−1 months when
 *   that puts them in the invoice being imported, or closer to it.
 * - Invoice files have no ids, so each row gets a deterministic one from its
 *   date, amount and description (plus a counter for identical rows): importing
 *   the same invoice twice is recognized as duplicates. The id keeps the
 *   description as printed, so cleaning the store's name never changes it.
 */
export function createRowCollector({
    period,
    closingDay,
    source = 'nubank',
}: {
    period: string;
    closingDay: number;
    /** Who issued the file; part of the ids. */
    source?: 'nubank' | 'fatura';
}) {
    const rows: ImportRow[] = [];
    const skipped: SkippedRow[] = [];
    const payments: ImportedPayment[] = [];
    const seen = new Map<string, number>();
    /** The n-th identical line gets its own id ("…#2"). */
    const uniqueId = (base: string) => {
        const count = (seen.get(base) ?? 0) + 1;
        seen.set(base, count);
        return count > 1 ? `${base}#${count}` : base;
    };
    return {
        skip(line: number, description: string, reason: string) {
            skipped.push({ line, description: description || '—', reason });
        },
        add(
            line: number,
            date: string,
            rawDescription: string,
            cents: bigint,
            category?: string,
            foreignAmount?: string,
        ) {
            const description = rawDescription.trim().replace(/\s+/g, ' ');
            if (cents === BigInt(0)) {
                this.skip(line, description, 'Valor zero.');
                return;
            }
            if (isInvoicePayment(description, cents)) {
                const amountInCents = (-cents).toString();
                payments.push({
                    id: uniqueId(`${source}-payment:${date}:${amountInCents}`),
                    paidAt: date,
                    amountInCents,
                });
                return;
            }
            let occurred = date;
            const installment = /parcela\s+(\d+)/i.exec(description);
            if (installment && periodOf(date, closingDay) !== period) {
                const shifted = shiftMonths(date, Number(installment[1]) - 1);
                const away = (day: string) => Math.abs(monthOffset(periodOf(day, closingDay), period));
                if (away(shifted) < away(date)) occurred = shifted;
            }
            rows.push({
                providerTransactionId: uniqueId(`${source}:${date}:${cents}:${description.toLowerCase()}`).slice(
                    0,
                    255,
                ),
                description: cleanStoreName(description).slice(0, 255),
                amountInCents: cents.toString(),
                occurredAt: `${occurred}T12:00:00-03:00`,
                date,
                outsidePeriod: periodOf(occurred, closingDay) !== period,
                ...(category ? { category: category.slice(0, 100) } : {}),
                ...(foreignAmount ? { foreignAmount } : {}),
            });
        },
        result(): ParsedInvoice {
            if (rows.length > MAX_IMPORT_ROWS)
                throw new InvoiceFileError(
                    `A fatura tem ${rows.length} compras; o limite é ${MAX_IMPORT_ROWS} por importação.`,
                );
            return { rows, skipped, payments };
        },
    };
}

type Charge = Parameters<ReturnType<typeof createRowCollector>['add']>;

/** Charges minus credits, as the invoice total counts them. */
export const sumRows = (rows: readonly ImportRow[]) =>
    rows.reduce((sum, row) => sum + BigInt(row.amountInCents), BigInt(0)).toString();

/**
 * Banks move the closing date a day or two from month to month, so a card day
 * that differs from the printed one is not wrong by itself: what matters is
 * whether the purchases fall in the invoice. Another day is suggested (one of
 * `days`, taken from the dates printed in the file) only when it fixes most of
 * those that do not.
 */
export function suggestClosingDay(
    charges: readonly Charge[],
    target: { period: string; closingDay: number },
    days: readonly number[],
) {
    const outsideWith = (closingDay: number) => {
        const collector = createRowCollector({ period: target.period, closingDay });
        charges.forEach((charge) => collector.add(...charge));
        return collector.result().rows.filter((row) => row.outsidePeriod).length;
    };
    const [best] = days.map((day) => ({ day, outside: outsideWith(day) })).sort((a, b) => a.outside - b.outside);
    return best && best.outside * 2 < outsideWith(target.closingDay) ? best.day : null;
}
