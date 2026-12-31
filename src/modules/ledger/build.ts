import { MAX_RANGE_MONTHS } from '@/lib/month-range';
import { cardChargeInPeriod, getInvoiceDueDate } from '@/modules/cards/invoice';
import { cycleForPeriod, invoicePeriodFor, type PastCycle } from '@/modules/cards/cycles';
import { incomeOccursIn, repeatsMonthly, type IncomeType } from '@/modules/income/recurrence';
import { chargeAt, chargeStart, paidOnItsOwn, type ChargeSchedule } from './charges';
import { expectImportedFixed } from './projection';
import { monthFromIndex, monthIndex, periodKey, addMonthsClamped } from '@/lib/period';

/**
 * The month ledger: every income and expense of a month, on a cash basis.
 *
 * - An expense paid outside a card counts in the month it is due: an installment
 *   plan in each of its months, a fixed expense every month until it ends.
 * - A card purchase (registered by hand or imported) is paid through its invoice and
 *   settled once the invoice is paid. The invoice counts in the month it closes (its
 *   "Fatura de" month), or in the month it is due when the card says so (`paymentMonth`).
 * - A salary or recurring income counts in every month it repeats.
 * - Settling an occurrence records its actual amount; cancelling it removes it
 *   from the totals. An income counts as received unless marked otherwise, and
 *   so does an automatic debit as paid, from its due date on.
 *
 * Every total of the app (overview, expenses, incomes, planning, reports) is
 * built from these entries, so they cannot disagree.
 */

export type OccurrenceStatus = 'PENDING' | 'SETTLED' | 'CANCELED';
export type PaymentMethod = 'PIX' | 'CREDIT' | 'DEBIT' | 'AUTOMATIC_DEBIT' | 'OTHER';

export interface LedgerCard {
    id: string;
    closingDay: number | null;
    dueDay: number | null;
    /** Which month's balance pays its invoices (default CLOSING). */
    paymentMonth?: InvoicePaymentMonth;
    cycleHistory?: readonly PastCycle[];
}

export type InvoicePaymentMonth = 'CLOSING' | 'DUE';

export interface LedgerExpenseSource extends ChargeSchedule {
    id: string;
    description: string;
    paymentMethod: PaymentMethod;
    cardId: string | null;
    categoryId: string | null;
    source: 'MANUAL' | 'IMPORTED';
}

export interface LedgerIncomeSource {
    id: string;
    description: string | null;
    amountInCents: bigint;
    type: IncomeType;
    date: Date | null;
    createdAt: Date;
    endsOn?: Date | null;
    categoryId: string | null;
}

export interface LedgerAdjustment {
    sourceId: string;
    dueMonth: Date;
    status: OccurrenceStatus;
    actualAmountInCents: bigint | null;
}

export interface LedgerInvoicePayment {
    cardId: string;
    period: string;
    amountInCents: bigint;
}

interface EntryBase {
    /** Unique within the month. */
    key: string;
    sourceId: string;
    description: string;
    /** Planned amount. */
    amountInCents: bigint;
    /** What counts in the totals: the settled amount, the planned one, or zero once cancelled. */
    effectiveAmountInCents: bigint;
    status: OccurrenceStatus;
    dueDate: Date;
    categoryId: string | null;
}

export interface LedgerExpense extends EntryBase {
    source: 'MANUAL' | 'IMPORTED';
    paymentMethod: PaymentMethod;
    fixed: boolean;
    /** The date of this charge in the expense's own schedule: of a card purchase, before its invoice's `dueDate`. */
    chargeDate: Date;
    installmentNumber: number;
    installmentCount: number;
    cardId: string | null;
    /**
     * The invoice that pays it (card purchases), or null when it is settled on its own.
     * `purchasedOn` is the purchase's own date; the entry's `dueDate` is the invoice's due date.
     */
    invoice: { cardId: string; period: string; purchasedOn: Date } | null;
    /** YYYY-MM month of its own occurrence record (settled on its own only). */
    occurrenceMonth: string | null;
    /** An imported fixed purchase expected again, not yet on an imported invoice (see projection.ts). */
    expected?: boolean;
}

export interface LedgerIncome extends EntryBase {
    type: IncomeType;
    occurrenceMonth: string;
}

export interface LedgerMonth {
    period: string;
    year: number;
    month: number;
    expenses: LedgerExpense[];
    incomes: LedgerIncome[];
    expenseTotalInCents: bigint;
    incomeTotalInCents: bigint;
    balanceInCents: bigint;
    pendingExpenseInCents: bigint;
    settledExpenseInCents: bigint;
    pendingIncomeInCents: bigint;
    settledIncomeInCents: bigint;
}

export interface LedgerInput {
    from: Date;
    count: number;
    cards: LedgerCard[];
    expenses: LedgerExpenseSource[];
    incomes: LedgerIncomeSource[];
    expenseAdjustments: LedgerAdjustment[];
    incomeAdjustments: LedgerAdjustment[];
    invoicePayments: LedgerInvoicePayment[];
    /** YYYY-MM-DD: automatic debits due until this day are paid. */
    today: string;
    /**
     * The current month: also expects the imported fixed purchases from it on (see
     * projection.ts). Only for planning; elsewhere the ledger has real charges only.
     */
    expectFixedFrom?: Date;
}

/** 5 years: the longest period the history filters offer. */
export const MAX_LEDGER_MONTHS = MAX_RANGE_MONTHS;

type CycledLedgerCard = {
    closingDay: number;
    dueDay: number;
    paymentMonth: InvoicePaymentMonth;
    cycleHistory?: readonly PastCycle[];
};

function validDay(day: number | null): day is number {
    return day !== null && Number.isInteger(day) && day >= 1 && day <= 31;
}

/** Whether a card has billing days: then its purchases are paid through its invoices, not one by one. */
export function hasBillingCycle(card: Pick<LedgerCard, 'closingDay' | 'dueDay'> | null | undefined) {
    return Boolean(card && validDay(card.closingDay) && validDay(card.dueDay));
}

function cycled(card: LedgerCard | undefined): CycledLedgerCard | null {
    if (!card || !validDay(card.closingDay) || !validDay(card.dueDay)) return null;
    return {
        closingDay: card.closingDay,
        dueDay: card.dueDay,
        paymentMonth: card.paymentMonth ?? 'CLOSING',
        cycleHistory: card.cycleHistory,
    };
}

function invoiceDueDate(card: CycledLedgerCard, period: string) {
    const cycle = cycleForPeriod(card, period);
    return getInvoiceDueDate(period, cycle.closingDay, cycle.dueDay);
}

/** `byDefault`: an expense is pending until paid (or debited on its own); an income counts as received unless marked otherwise. */
function effective(planned: bigint, adjustment: LedgerAdjustment | undefined, byDefault: OccurrenceStatus = 'PENDING') {
    const status = adjustment?.status ?? byDefault;
    if (status === 'CANCELED') return { status, effectiveAmountInCents: BigInt(0) };
    return { status, effectiveAmountInCents: adjustment?.actualAmountInCents ?? planned };
}

/** Pending and settled sums of a month's entries, and its balance. */
export function totalLedgerMonth(
    month: Pick<LedgerMonth, 'period' | 'year' | 'month' | 'expenses' | 'incomes'>,
): LedgerMonth {
    const sum = (items: EntryBase[], status: OccurrenceStatus) =>
        items.reduce(
            (total, item) => total + (item.status === status ? item.effectiveAmountInCents : BigInt(0)),
            BigInt(0),
        );
    const pendingExpenseInCents = sum(month.expenses, 'PENDING');
    const settledExpenseInCents = sum(month.expenses, 'SETTLED');
    const pendingIncomeInCents = sum(month.incomes, 'PENDING');
    const settledIncomeInCents = sum(month.incomes, 'SETTLED');
    const expenseTotalInCents = pendingExpenseInCents + settledExpenseInCents;
    const incomeTotalInCents = pendingIncomeInCents + settledIncomeInCents;
    return {
        ...month,
        expenseTotalInCents,
        incomeTotalInCents,
        balanceInCents: incomeTotalInCents - expenseTotalInCents,
        pendingExpenseInCents,
        settledExpenseInCents,
        pendingIncomeInCents,
        settledIncomeInCents,
    };
}

export function buildLedger(input: LedgerInput): LedgerMonth[] {
    const { from, count } = input;
    if (!Number.isInteger(count) || count < 1 || count > MAX_LEDGER_MONTHS || Number.isNaN(from.getTime())) {
        throw new Error('Invalid ledger window');
    }

    const cards = new Map(input.cards.map((card) => [card.id, card]));
    const adjustmentKey = (sourceId: string, month: Date) => sourceId + ':' + periodKey(month);
    const expenseAdjustments = new Map(input.expenseAdjustments.map((a) => [adjustmentKey(a.sourceId, a.dueMonth), a]));
    const incomeAdjustments = new Map(input.incomeAdjustments.map((a) => [adjustmentKey(a.sourceId, a.dueMonth), a]));
    const paid = new Map<string, bigint>();
    for (const payment of input.invoicePayments) {
        const key = payment.cardId + ':' + payment.period;
        paid.set(key, (paid.get(key) ?? BigInt(0)) + payment.amountInCents);
    }

    const first = monthIndex(from);

    const cycleOf = (expense: LedgerExpenseSource) =>
        expense.paymentMethod === 'CREDIT' && expense.cardId ? cycled(cards.get(expense.cardId)) : null;
    const { expectFixedFrom } = input;
    const expectedIn = expectFixedFrom
        ? expectImportedFixed(
              input.expenses.flatMap((expense) => {
                  if (expense.source !== 'IMPORTED' || !expense.cardId) return [];
                  const card = cycleOf(expense);
                  const start = chargeStart(expense);
                  const period = card ? invoicePeriodFor(card, start) : periodKey(start);
                  return [{ ...expense, cardId: expense.cardId, period }];
              }),
              expectFixedFrom,
          )
        : null;
    /** The expense repeating, when it is expected again in `period` as seen from the ledger month `index`. */
    const asExpected = (expense: LedgerExpenseSource, period: string, index: number) =>
        expectFixedFrom && index >= monthIndex(expectFixedFrom) && expectedIn?.(expense.id, period)
            ? { ...expense, source: 'MANUAL' as const }
            : null;

    return Array.from({ length: count }, (_, offset) => {
        const index = first + offset;
        const start = monthFromIndex(index);
        const period = periodKey(start);
        const expenses: LedgerExpense[] = [];

        for (const expense of input.expenses) {
            const base = {
                sourceId: expense.id,
                description: expense.description,
                source: expense.source,
                paymentMethod: expense.paymentMethod,
                fixed: expense.type === 'FIXED',
                categoryId: expense.categoryId,
                cardId: expense.cardId,
            };
            const card = cycleOf(expense);

            if (card && expense.cardId) {
                // Paid in the closing month, this month's invoice counts now. Paid when due, an
                // invoice is due in its own month or the next: only these two can be due now.
                const periods = card.paymentMonth === 'DUE' ? [periodKey(monthFromIndex(index - 1)), period] : [period];
                for (const invoicePeriod of periods) {
                    // An invoice with a payment is already known: nothing else is expected in it.
                    const expected = paid.has(expense.cardId + ':' + invoicePeriod)
                        ? null
                        : asExpected(expense, invoicePeriod, index);
                    const charge = cardChargeInPeriod(card, expected ?? expense, invoicePeriod);
                    if (!charge) continue;
                    const dueDate = invoiceDueDate(card, invoicePeriod);
                    if (card.paymentMonth === 'DUE' && monthIndex(dueDate) !== index) continue;
                    expenses.push({
                        ...base,
                        key: `expense:${expense.id}:${invoicePeriod}`,
                        amountInCents: charge.amountInCents,
                        effectiveAmountInCents: charge.amountInCents,
                        status: 'PENDING',
                        dueDate,
                        chargeDate: addMonthsClamped(
                            chargeStart(expense),
                            monthIndex(charge.scheduleMonth) - monthIndex(chargeStart(expense)),
                        ),
                        installmentNumber: charge.installmentNumber,
                        installmentCount: charge.installmentCount,
                        invoice: { cardId: expense.cardId, period: invoicePeriod, purchasedOn: chargeStart(expense) },
                        occurrenceMonth: null,
                        ...(expected ? { expected: true } : {}),
                    });
                }
                continue;
            }

            const firstDue = chargeStart(expense);
            const chargeOffset = index - monthIndex(firstDue);
            const expected = asExpected(expense, period, index);
            const charge = chargeAt(expected ?? expense, chargeOffset);
            if (!charge) continue;
            const adjustment = expenseAdjustments.get(adjustmentKey(expense.id, charge.scheduleMonth));
            const dueDate = addMonthsClamped(firstDue, chargeOffset);
            const debited = paidOnItsOwn(expense.paymentMethod, dueDate, input.today);
            expenses.push({
                ...base,
                key: `expense:${expense.id}:${period}`,
                amountInCents: charge.amountInCents,
                ...effective(charge.amountInCents, adjustment, debited ? 'SETTLED' : 'PENDING'),
                dueDate,
                chargeDate: dueDate,
                installmentNumber: charge.installmentNumber,
                installmentCount: charge.installmentCount,
                invoice: null,
                occurrenceMonth: period,
                ...(expected ? { expected: true } : {}),
            });
        }

        // A card purchase is settled when its invoice is paid in full.
        const invoiceTotals = new Map<string, bigint>();
        for (const expense of expenses) {
            if (!expense.invoice) continue;
            const key = expense.invoice.cardId + ':' + expense.invoice.period;
            invoiceTotals.set(key, (invoiceTotals.get(key) ?? BigInt(0)) + expense.amountInCents);
        }
        for (const expense of expenses) {
            if (!expense.invoice) continue;
            const key = expense.invoice.cardId + ':' + expense.invoice.period;
            const paidInCents = paid.get(key) ?? BigInt(0);
            if (paidInCents > BigInt(0) && paidInCents >= (invoiceTotals.get(key) ?? BigInt(0))) {
                expense.status = 'SETTLED';
            }
        }

        const incomes: LedgerIncome[] = [];
        for (const income of input.incomes) {
            if (!incomeOccursIn(income, start)) continue;
            const firstDue = income.date ?? income.createdAt;
            const incomeOffset = index - monthIndex(firstDue);
            incomes.push({
                key: `income:${income.id}:${period}`,
                sourceId: income.id,
                description: income.description ?? 'Entrada',
                type: income.type,
                categoryId: income.categoryId,
                amountInCents: income.amountInCents,
                ...effective(income.amountInCents, incomeAdjustments.get(adjustmentKey(income.id, start)), 'SETTLED'),
                dueDate: repeatsMonthly(income.type) ? addMonthsClamped(firstDue, incomeOffset) : firstDue,
                occurrenceMonth: period,
            });
        }

        const byDate = (a: EntryBase, b: EntryBase) =>
            a.dueDate.getTime() - b.dueDate.getTime() || a.key.localeCompare(b.key);
        return totalLedgerMonth({
            period,
            year: start.getUTCFullYear(),
            month: start.getUTCMonth() + 1,
            expenses: expenses.sort(byDate),
            incomes: incomes.sort(byDate),
        });
    });
}
