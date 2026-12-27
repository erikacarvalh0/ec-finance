/*
 * Months and calendar dates. A period is a month as "YYYY-MM"; in dates, a
 * month is its first day, and every calendar date is UTC midnight, as in the
 * database. For "now" in the user's time zone, see lib/local-date.ts.
 */

export const PERIOD = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

export function isPeriod(value: unknown): value is string {
    return typeof value === 'string' && PERIOD.test(value);
}

/** Calendar date ("YYYY-MM-DD") → UTC midnight. */
export function utcDate(date: string): Date {
    return new Date(`${date}T00:00:00.000Z`);
}

/** The first day of a period. */
export function periodStart(period: string): Date {
    return utcDate(`${period}-01`);
}

export function periodKey(date: Date): string {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Months counted from year 0, to compare months and move between them. */
export function monthIndex(date: Date): number {
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function monthFromIndex(index: number): Date {
    return new Date(Date.UTC(Math.floor(index / 12), index % 12, 1));
}

export function periodIndex(period: string): number {
    const [year, month] = period.split('-').map(Number);
    return year * 12 + month - 1;
}

/** The period `offset` months later (earlier when negative). */
export function shiftPeriod(period: string, offset: number): string {
    return periodKey(monthFromIndex(periodIndex(period) + offset));
}

/** `day` in the month of `date`, or that month's last day when it is shorter (31 in February → 28 or 29). */
export function clampedDay(date: Date, day: number): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
}

/** The same day `offset` months later, clamped to that month's last day (Jan 31 + 1 → Feb 28). */
export function addMonthsClamped(date: Date, offset: number): Date {
    if (!Number.isInteger(offset) || Number.isNaN(date.getTime())) {
        throw new Error('Invalid calendar date');
    }

    return clampedDay(monthFromIndex(monthIndex(date) + offset), date.getUTCDate());
}
