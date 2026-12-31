import { importedInstallment } from '@/modules/transactions/invoice-fields';
import { ValidationError } from '@/lib/errors';
import { chargeAt, chargeStart, type Charge, type ChargeSchedule } from '@/modules/ledger/charges';
import { cycleForPeriod, invoicePeriodFor, type CycledCard, type PastCycle } from './cycles';
import {
    addMonthsClamped,
    periodIndex,
    clampedDay,
    isPeriod,
    monthFromIndex,
    monthIndex,
    periodKey,
    periodStart,
} from '@/lib/period';

export interface InvoiceCard {
    id: string;
    closingDay: number | null;
    dueDay: number | null;
    /** Earlier cycles, for invoices before a change of closing or due day (see cycles.ts). */
    cycleHistory?: readonly PastCycle[];
}

export interface CardExpense {
    id: string;
    description: string;
    amountInCents: bigint;
    installments: number;
    /** A fixed expense registered by hand charges every invoice (until `endsOn`); defaults to a one-off. */
    type?: 'FIXED' | 'VARIABLE';
    startsOn?: Date | null;
    endsOn?: Date | null;
    date: Date | null;
    createdAt: Date;
    /** Defaults to a manual expense. */
    source?: 'MANUAL' | 'IMPORTED';
    category?: { name: string; color?: string | null } | null;
}

/**
 * The charge a card expense puts on the invoice of `period`, or null.
 * Its first charge goes to the invoice its purchase date falls in, and each
 * later one (installment or fixed repetition) to the following invoices.
 */
export function cardChargeInPeriod(card: CycledCard, expense: ChargeSchedule, period: string): Charge | null {
    const first = invoicePeriodFor(card, chargeStart(expense));
    return chargeAt(expense, periodIndex(period) - periodIndex(first));
}

interface InvoiceLine {
    /** Unique within the invoice. */
    id: string;
    expenseId: string;
    /** YYYY-MM month of this charge in the expense's own schedule. */
    chargeMonth: string;
    description: string;
    amountInCents: bigint;
    installmentLabel: string | null;
    source: 'IMPORTED' | 'MANUAL';
    date: Date;
    category?: string | null;
    categoryColor?: string | null;
    fixed: boolean;
}

function validDay(day: number | null): day is number {
    return Number.isInteger(day) && day !== null && day >= 1 && day <= 31;
}

/** The month of an invoice; refuses anything but YYYY-MM. */
export function invoiceMonth(period: string): Date {
    if (!isPeriod(period)) throw new ValidationError('Invalid invoice period');
    return periodStart(period);
}

/** The day an invoice closes: `closingDay`, or the month's last day when it is shorter. */
export function getInvoiceClosingDate(period: string, closingDay: number): Date {
    return clampedDay(invoiceMonth(period), closingDay);
}

export function getInvoicePeriod(date: Date, closingDay: number): string {
    if (!validDay(closingDay) || Number.isNaN(date.getTime())) {
        throw new Error('Invalid billing cycle date');
    }

    const closed = date.getUTCDate() >= clampedDay(date, closingDay).getUTCDate();
    return periodKey(monthFromIndex(monthIndex(date) + (closed ? 1 : 0)));
}

export function getInvoiceDueDate(period: string, closingDay: number, dueDay: number): Date {
    const month = invoiceMonth(period);

    if (!validDay(closingDay) || !validDay(dueDay)) {
        throw new Error('Invalid billing cycle');
    }

    const due = clampedDay(month, dueDay);
    return due > clampedDay(month, closingDay) ? due : clampedDay(addMonthsClamped(month, 1), dueDay);
}

export function buildCardInvoice(card: InvoiceCard, period: string, expenses: CardExpense[]) {
    invoiceMonth(period);

    if (!validDay(card.closingDay) || !validDay(card.dueDay)) {
        throw new ValidationError('Card billing cycle is not configured');
    }

    const cycled = { closingDay: card.closingDay, dueDay: card.dueDay, cycleHistory: card.cycleHistory };
    const cycle = cycleForPeriod(cycled, period);
    const lines: InvoiceLine[] = [];

    for (const expense of expenses) {
        const type = expense.type ?? 'VARIABLE';
        const source = expense.source ?? 'MANUAL';
        const charge = cardChargeInPeriod(cycled, { ...expense, type, source }, period);

        if (!charge) {
            continue;
        }

        lines.push({
            id: `${expense.id}:${charge.installmentNumber}`,
            expenseId: expense.id,
            chargeMonth: periodKey(charge.scheduleMonth),
            description: expense.description,
            amountInCents: charge.amountInCents,
            installmentLabel:
                charge.installmentCount > 1
                    ? `${charge.installmentNumber}/${charge.installmentCount}`
                    : source === 'IMPORTED'
                      ? importedInstallment(expense.description)
                      : null,
            source,
            date: expense.date ?? expense.createdAt,
            category: expense.category?.name,
            categoryColor: expense.category?.color,
            fixed: type === 'FIXED',
        });
    }

    // Statement order: by purchase date, then by when each was registered. A stable order
    // keeps rows in place when one is edited (the database returns rows in any order).
    const registered = new Map(expenses.map((expense) => [expense.id, expense.createdAt.getTime()]));
    lines.sort(
        (a, b) =>
            a.date.getTime() - b.date.getTime() ||
            (registered.get(a.expenseId) ?? 0) - (registered.get(b.expenseId) ?? 0) ||
            a.id.localeCompare(b.id),
    );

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
