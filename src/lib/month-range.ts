import { currentMonth } from './local-date';
import { isPeriod, periodIndex, shiftPeriod } from './period';

/** What the "Período" filter offers; '' is a single month. */
export const RANGE_OPTIONS = ['', 'year', '12m', '5y', 'custom'] as const;
export type RangeOption = (typeof RANGE_OPTIONS)[number];

/** The longest period, 5 years. */
export const MAX_RANGE_MONTHS = 60;

/** Months from `from` to `to`, both included (YYYY-MM). */
export type MonthRange = { option: RangeOption; from: string; to: string };

export const rangeLength = ({ from, to }: Pick<MonthRange, 'from' | 'to'>) => periodIndex(to) - periodIndex(from) + 1;

/** Why a custom period cannot be applied, or null. */
export function rangeError(from: unknown, to: unknown): string | null {
    if (!isPeriod(from) || !isPeriod(to)) return 'Escolha o mês inicial e o final.';
    const length = rangeLength({ from, to });
    if (length < 1) return 'O mês inicial precisa vir antes do final.';
    return length > MAX_RANGE_MONTHS ? 'O período pode ter no máximo 5 anos.' : null;
}

/** The months a URL asks for; anything invalid is the current month. */
export function parseMonthRange(
    query: { period?: unknown; month?: unknown; from?: unknown; to?: unknown },
    now = new Date(),
): MonthRange {
    const current = currentMonth(now);
    const option = RANGE_OPTIONS.find((item) => item === query.period) ?? '';
    const year = current.slice(0, 4);
    if (option === 'year') return { option, from: `${year}-01`, to: `${year}-12` };
    if (option === '12m') return { option, from: shiftPeriod(current, -11), to: current };
    if (option === '5y') return { option, from: shiftPeriod(current, 1 - MAX_RANGE_MONTHS), to: current };
    if (option === 'custom' && !rangeError(query.from, query.to))
        return { option, from: query.from as string, to: query.to as string };
    const month = isPeriod(query.month) ? query.month : current;
    return { option: '', from: month, to: month };
}

/** The month new records start in: the one on screen, or the closest to today's in a longer period. */
export function monthInRange({ from, to }: MonthRange, now = new Date()) {
    const current = currentMonth(now);
    if (current < from) return from;
    return current > to ? to : current;
}

/**
 * How many months an average covers: from the first with something found to the
 * end of the period, without the future months after the last one found.
 */
export function monthsToAverage(range: MonthRange, found: readonly string[], now = new Date()) {
    if (found.length === 0) return null;
    const first = found.reduce((a, b) => (a < b ? a : b));
    const last = found.reduce((a, b) => (a > b ? a : b));
    const current = currentMonth(now);
    const end = range.to < current ? range.to : current;
    return { from: first, count: rangeLength({ from: first, to: end > last ? end : last }) };
}
