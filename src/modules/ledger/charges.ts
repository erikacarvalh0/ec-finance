import { monthFromIndex, monthIndex } from '@/lib/period';

/** What decides when an expense charges: shared by the month ledger and the card invoices. */
export interface ChargeSchedule {
    amountInCents: bigint;
    installments: number;
    type: 'FIXED' | 'VARIABLE';
    date: Date | null;
    createdAt: Date;
    /** Nothing charges before its month: the expense continues another one, changed from then on. */
    startsOn?: Date | null;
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

export function chargeStart(expense: Pick<ChargeSchedule, 'date' | 'createdAt'>): Date {
    return expense.date ?? expense.createdAt;
}

/** Whether it charges every month until it ends (an imported purchase is one real charge, even when fixed). */
export function repeatsEveryMonth(expense: Pick<ChargeSchedule, 'type' | 'installments' | 'source'>): boolean {
    return expense.type === 'FIXED' && expense.installments === 1 && expense.source !== 'IMPORTED';
}

/** Whether it charges in a single month: neither repeats nor has installments. */
export function chargesOnce(expense: Pick<ChargeSchedule, 'type' | 'installments' | 'source'>): boolean {
    return expense.installments === 1 && !repeatsEveryMonth(expense);
}

/**
 * The `offset`-th charge of an expense (0 is the first), or null when it has none:
 * an installment plan charges its share for `installments` months, a fixed expense
 * registered by hand every month, anything else (an imported purchase too) once. Nothing charges before the month of `startsOn` or after the month of `endsOn`.
 */
export function chargeAt(expense: ChargeSchedule, offset: number): Charge | null {
    if (!Number.isInteger(offset) || offset < 0) return null;
    const scheduleMonth = monthFromIndex(monthIndex(chargeStart(expense)) + offset);
    if (expense.startsOn && monthIndex(scheduleMonth) < monthIndex(expense.startsOn)) return null;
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

    if (!repeatsEveryMonth(expense) && offset > 0) return null;
    return { amountInCents: expense.amountInCents, installmentNumber: 1, installmentCount: 1, scheduleMonth };
}

/**
 * Whether a charge counts as paid with no mark of its own: an automatic debit,
 * from its due date on. `today` is YYYY-MM-DD in the app's time zone.
 */
export function paidOnItsOwn(paymentMethod: string, dueDate: Date, today: string): boolean {
    return paymentMethod === 'AUTOMATIC_DEBIT' && dueDate.toISOString().slice(0, 10) <= today;
}
