import { addMonthsClamped } from '@/modules/forecast/schedule';
import { ValidationError } from '@/lib/errors';
import { chargeAt, chargeStart, periodIndex, type Charge, type ChargeSchedule } from '@/modules/ledger/charges';
import { cycleForPeriod, invoicePeriodFor, type CycledCard, type PastCycle } from './cycles';

export interface InvoiceCard {
    id: string;
    closingDay: number | null;
    dueDay: number | null;
    /** Earlier cycles, for invoices before a change of closing or due day (see cycles.ts). */
    cycleHistory?: readonly PastCycle[];
}

export interface CardPurchase {
    id: string;
    description: string;
    amountInCents: bigint;
    occurredAt: Date;
    isFixed?: boolean;
}

export interface ManualCardExpense {
    id: string;
    description: string;
    amountInCents: bigint;
    installments: number;
    /** A fixed expense charges every invoice (until `endsOn`); defaults to a one-off. */
    type?: 'FIXED' | 'VARIABLE';
    endsOn?: Date | null;
    date: Date | null;
    createdAt: Date;
    linkedTransactionId: string | null;
    category?: { name: string } | null;
}

/**
 * The charge a manual card expense puts on the invoice of `period`, or null.
 * Its first charge goes to the invoice its purchase date falls in, and each
 * later one (installment or fixed repetition) to the following invoices.
 */
export function cardChargeInPeriod(card: CycledCard, expense: ChargeSchedule, period: string): Charge | null {
    const first = invoicePeriodFor(card, chargeStart(expense));
    return chargeAt(expense, periodIndex(period) - periodIndex(first));
}

interface InvoiceLine {
    id: string;
    description: string;
    amountInCents: bigint;
    installmentLabel: string | null;
    source: 'IMPORTED' | 'MANUAL';
    date: Date;
    category?: string | null;
    /** Imported card transactions only: marked as a fixed expense. */
    isFixed?: boolean;
}

function monthStart(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function monthKey(date: Date): string {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function lastDay(year: number, monthIndex: number): number {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function validDay(day: number | null): day is number {
    return Number.isInteger(day) && day !== null && day >= 1 && day <= 31;
}

function validMonth(period: string): Date {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
        throw new ValidationError('Invalid invoice period');
    }

    const [year, month] = period.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, 1));

    if (parsed.getUTCFullYear() !== year) {
        throw new ValidationError('Invalid invoice period');
    }

    return parsed;
}

export function getInvoicePeriod(date: Date, closingDay: number): string {
    if (!validDay(closingDay) || Number.isNaN(date.getTime())) {
        throw new Error('Invalid billing cycle date');
    }

    const start = monthStart(date);
    const closingDate = Math.min(closingDay, lastDay(start.getUTCFullYear(), start.getUTCMonth()));
    const periodStart = date.getUTCDate() > closingDate ? addMonthsClamped(start, 1) : start;

    return monthKey(periodStart);
}

export function getInvoiceDueDate(period: string, closingDay: number, dueDay: number): Date {
    const start = validMonth(period);

    if (!validDay(closingDay) || !validDay(dueDay)) {
        throw new Error('Invalid billing cycle');
    }

    const closing = Math.min(closingDay, lastDay(start.getUTCFullYear(), start.getUTCMonth()));
    const thisMonthDue = Math.min(dueDay, lastDay(start.getUTCFullYear(), start.getUTCMonth()));

    if (thisMonthDue > closing) {
        return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), thisMonthDue));
    }

    const nextMonth = addMonthsClamped(start, 1);

    return new Date(
        Date.UTC(
            nextMonth.getUTCFullYear(),
            nextMonth.getUTCMonth(),
            Math.min(dueDay, lastDay(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth())),
        ),
    );
}

export function buildCardInvoice(
    card: InvoiceCard,
    period: string,
    purchases: CardPurchase[],
    expenses: ManualCardExpense[],
) {
    validMonth(period);

    if (!validDay(card.closingDay) || !validDay(card.dueDay)) {
        throw new ValidationError('Card billing cycle is not configured');
    }

    const cycled = { closingDay: card.closingDay, dueDay: card.dueDay, cycleHistory: card.cycleHistory };
    const cycle = cycleForPeriod(cycled, period);
    const lines: InvoiceLine[] = [];
    const linkedIds = new Set(expenses.map((expense) => expense.linkedTransactionId).filter(Boolean));

    for (const purchase of purchases) {
        if (invoicePeriodFor(cycled, purchase.occurredAt) !== period) {
            continue;
        }

        lines.push({
            id: purchase.id,
            description: purchase.description,
            amountInCents: purchase.amountInCents,
            installmentLabel: null,
            source: 'IMPORTED',
            date: purchase.occurredAt,
            isFixed: purchase.isFixed ?? false,
        });
    }

    for (const expense of expenses) {
        if (expense.linkedTransactionId && linkedIds.has(expense.linkedTransactionId)) {
            // Explicitly linked entries are represented only by the imported transaction.
            continue;
        }

        const charge = cardChargeInPeriod(cycled, { ...expense, type: expense.type ?? 'VARIABLE' }, period);

        if (!charge) {
            continue;
        }

        lines.push({
            id: `${expense.id}:${charge.installmentNumber}`,
            description: expense.description,
            amountInCents: charge.amountInCents,
            installmentLabel:
                charge.installmentCount > 1 ? `${charge.installmentNumber}/${charge.installmentCount}` : null,
            source: 'MANUAL',
            date: expense.date ?? expense.createdAt,
            category: expense.category?.name,
        });
    }

    return {
        period,
        cardId: card.id,
        // The days of this invoice's own cycle (an earlier one, if the card changed after it).
        closingDay: cycle.closingDay,
        dueDate: getInvoiceDueDate(period, cycle.closingDay, cycle.dueDay),
        lines,
        totalInCents: lines.reduce((total, line) => total + line.amountInCents, BigInt(0)),
    };
}
