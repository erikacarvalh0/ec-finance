// Display formatting shared by pages and components (pt-BR). Money lives in
// src/lib/money.ts (formatCurrency). Dates in the database are UTC midnight
// calendar dates, so they are always formatted in UTC.

import { periodStart } from './period';

const percentFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const signedPercentFormat = new Intl.NumberFormat('pt-BR', {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
});
const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const monthFormats = {
    long: new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    short: new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
};

/** 0.125 → "12,5%"; with `signed`, 0.125 → "+12,5%" (zero stays "0%"). */
export function formatPercent(fraction: number, { signed = false }: { signed?: boolean } = {}): string {
    return (signed ? signedPercentFormat : percentFormat).format(fraction);
}

/** Calendar date → "31/12/2026". */
export function formatDate(date: Date): string {
    return dateFormat.format(date);
}

/** Month (a Date or "YYYY-MM") → "dezembro de 2026" (long) or "dez. de 2026" (short). */
export function formatMonth(month: Date | string, style: 'long' | 'short' = 'long'): string {
    const date = typeof month === 'string' ? periodStart(month.slice(0, 7)) : month;
    return monthFormats[style].format(date);
}

/** Plain number with fixed decimals, e.g. formatNumber(1234.5, 2) → "1.234,50". */
export function formatNumber(value: number, digits: number): string {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
