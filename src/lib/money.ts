/**
 * Money helpers shared by pages and client components.
 *
 * Amounts travel as integer cents (bigint on the server, decimal strings in
 * JSON). User input is typed in reais ("150", "150,5", "150.50").
 */
import { ValidationError } from './errors';

const REAIS_INPUT = /^(\d+)(?:[.,](\d{1,2}))?$/;
/** The masked form the money fields show, e.g. "1.234,56". */
const GROUPED_REAIS_INPUT = /^\d{1,3}(?:\.\d{3})+,\d{1,2}$/;
const HUNDRED = BigInt(100);
const ZERO = BigInt(0);
/** What a PostgreSQL BIGINT column holds. */
export const MAX_CENTS = BigInt('9223372036854775807');
export const MIN_CENTS = BigInt('-9223372036854775808');

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Cents from a request (digits already validated by its schema), refused when the database cannot hold them. */
export function parseCents(digits: string, errorMessage = 'Amount exceeds the supported range'): bigint {
    const cents = BigInt(digits);
    if (cents > MAX_CENTS || cents < MIN_CENTS) throw new ValidationError(errorMessage);
    return cents;
}

/**
 * Parses a reais amount typed by the user into integer cents.
 * Accepts up to two decimal places with either "," or "." as separator, and
 * the masked form with thousands dots and currency ("R$ 1.234,56").
 * Returns null when the text is not a valid non-negative amount.
 */
export function parseReaisToCents(value: string): bigint | null {
    // The money fields show the currency ("R$ 1.234,56").
    const trimmed = value.trim().replace(/^R\$\s*/, '');
    const match = REAIS_INPUT.exec(GROUPED_REAIS_INPUT.test(trimmed) ? trimmed.replaceAll('.', '') : trimmed);

    if (!match) {
        return null;
    }

    return BigInt(match[1]) * HUNDRED + BigInt((match[2] ?? '').padEnd(2, '0'));
}

/**
 * Same as {@link parseReaisToCents}, but throws the given user-facing
 * messages so form handlers can surface them as feedback. Returns the cents
 * as a decimal string, ready for a JSON payload.
 */
export function reaisInputToCents(value: string, messages: { invalid: string; notPositive?: string }): string {
    const cents = parseReaisToCents(value);

    if (cents === null) {
        throw new Error(messages.invalid);
    }

    if (messages.notPositive && cents <= ZERO) {
        throw new Error(messages.notPositive);
    }

    return cents.toString();
}

/** Formats cents the way the money fields show them while typing, e.g. 123456 → "1.234,56". */
export function formatReaisInput(cents: bigint | string): string {
    const value = BigInt(cents);
    const sign = value < ZERO ? '-' : '';
    const absolute = value < ZERO ? -value : value;
    const reais = (absolute / HUNDRED).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

    return `${sign}${reais},${(absolute % HUNDRED).toString().padStart(2, '0')}`;
}

/**
 * Masks what the user typed in a money field: the digits are read as cents,
 * so typing "1", "12", "1234" shows "0,01", "0,12", "12,34". Empty stays empty.
 */
export function maskReaisInput(typed: string): string {
    const digits = typed
        .replace(/\D/g, '')
        .replace(/^0+(?=\d)/, '')
        .slice(0, 15);

    return digits ? formatReaisInput(digits) : '';
}

/** Formats cents as the default value of a reais input, e.g. 9900 → "99.00". */
export function centsToReaisInput(cents: bigint | string): string {
    const value = BigInt(cents);
    const sign = value < ZERO ? '-' : '';
    const absolute = value < ZERO ? -value : value;

    return `${sign}${absolute / HUNDRED}.${(absolute % HUNDRED).toString().padStart(2, '0')}`;
}

/**
 * Formats cents as Brazilian currency, e.g. 123456 → "R$ 1.234,56".
 * Bigint amounts are formatted exactly, without floating-point rounding.
 */
export function formatCurrency(cents: bigint | number): string {
    if (typeof cents === 'number') {
        return brl.format(cents / 100);
    }

    const whole = cents / HUNDRED;
    const fraction = cents % HUNDRED;
    const absoluteFraction = fraction < ZERO ? -fraction : fraction;

    return brl
        .formatToParts(cents < ZERO && whole === ZERO ? -0 : whole)
        .map((part) => (part.type === 'fraction' ? absoluteFraction.toString().padStart(2, '0') : part.value))
        .join('');
}
