/**
 * Money helpers shared by pages and client components.
 *
 * Amounts travel as integer cents (bigint on the server, decimal strings in
 * JSON). User input is typed in reais ("150", "150,5", "150.50").
 */

const REAIS_INPUT = /^(\d+)(?:[.,](\d{1,2}))?$/;
const HUNDRED = BigInt(100);
const ZERO = BigInt(0);

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Parses a reais amount typed by the user into integer cents.
 * Accepts up to two decimal places with either "," or "." as separator.
 * Returns null when the text is not a valid non-negative amount.
 */
export function parseReaisToCents(value: string): bigint | null {
    const match = REAIS_INPUT.exec(value.trim());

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
export function reaisInputToCents(
    value: string,
    messages: { invalid: string; notPositive?: string },
): string {
    const cents = parseReaisToCents(value);

    if (cents === null) {
        throw new Error(messages.invalid);
    }

    if (messages.notPositive && cents <= ZERO) {
        throw new Error(messages.notPositive);
    }

    return cents.toString();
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

    return brl.formatToParts(cents < ZERO && whole === ZERO ? -0 : whole)
        .map((part) => part.type === 'fraction'
            ? absoluteFraction.toString().padStart(2, '0')
            : part.value)
        .join('');
}
