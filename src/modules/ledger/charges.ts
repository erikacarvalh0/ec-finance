/** What decides when an expense charges: shared by the month ledger and the card invoices. */
export interface ChargeSchedule {
    amountInCents: bigint;
    installments: number;
    type: 'FIXED' | 'VARIABLE';
    date: Date | null;
    createdAt: Date;
    endsOn?: Date | null;
    /** An imported purchase is one real charge: even when fixed, the next month comes in the next invoice. */
    source?: 'MANUAL' | 'IMPORTED';
}

export interface Charge {
    /** Planned amount of this charge (an installment's share, or the whole amount). */
    amountInCents: bigint;
    installmentNumber: number;
    installmentCount: number;
    /** First day of the month this charge belongs to in the expense's own schedule (its occurrence key). */
    scheduleMonth: Date;
}

export function monthIndex(date: Date): number {
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function monthFromIndex(index: number): Date {
    return new Date(Date.UTC(Math.floor(index / 12), index % 12, 1));
}

export function periodKey(date: Date): string {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function periodIndex(period: string): number {
    const [year, month] = period.split('-').map(Number);
    return year * 12 + month - 1;
}

/** The same day `offset` months later, clamped to that month's last day (Jan 31 + 1 → Feb 28). */
export function addMonthsClamped(date: Date, offset: number): Date {
    if (!Number.isInteger(offset) || Number.isNaN(date.getTime())) {
        throw new Error('Invalid calendar date');
    }

    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();
    const endOfTarget = new Date(Date.UTC(year, month + offset + 1, 0)).getUTCDate();

    return new Date(Date.UTC(year, month + offset, Math.min(day, endOfTarget)));
}

export function chargeStart(expense: Pick<ChargeSchedule, 'date' | 'createdAt'>): Date {
    return expense.date ?? expense.createdAt;
}

/**
 * The `offset`-th charge of an expense (0 is the first), or null when it has none:
 * an installment plan charges its share for `installments` months, a fixed expense
 * registered by hand every month, anything else (an imported purchase too) once. Nothing charges after the month of `endsOn`.
 */
export function chargeAt(expense: ChargeSchedule, offset: number): Charge | null {
    if (!Number.isInteger(offset) || offset < 0) return null;
    const scheduleMonth = monthFromIndex(monthIndex(chargeStart(expense)) + offset);
    if (expense.endsOn && monthIndex(scheduleMonth) > monthIndex(expense.endsOn)) return null;

    if (expense.installments > 1) {
        if (offset >= expense.installments) return null;
        const count = BigInt(expense.installments);
        const base = expense.amountInCents / count;
        const remainder = expense.amountInCents % count;
        return {
            amountInCents: base + (BigInt(offset) < remainder ? BigInt(1) : BigInt(0)),
            installmentNumber: offset + 1,
            installmentCount: expense.installments,
            scheduleMonth,
        };
    }

    const repeats = expense.type === 'FIXED' && expense.source !== 'IMPORTED';
    if (!repeats && offset > 0) return null;
    return { amountInCents: expense.amountInCents, installmentNumber: 1, installmentCount: 1, scheduleMonth };
}
