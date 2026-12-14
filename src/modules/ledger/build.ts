import { cardChargeInPeriod, getInvoiceDueDate } from '@/modules/cards/invoice';
import { cycleForPeriod, invoicePeriodFor, type PastCycle } from '@/modules/cards/cycles';
import { addMonthsClamped } from '@/modules/forecast/schedule';
import { incomeOccursIn, repeatsMonthly, type IncomeType } from '@/modules/income/recurrence';
import { chargeAt, chargeStart, monthFromIndex, monthIndex, periodKey, type ChargeSchedule } from './charges';

/**
 * The month ledger: every income and expense of a month, on a cash basis.
 *
 * - An expense paid outside a card counts in the month it is due: an installment
 *   plan in each of its months, a fixed expense every month until it ends.
 * - A card purchase (manual or imported) counts in the month its invoice is due,
 *   and is paid through that invoice: it is settled once the invoice is paid.
 * - A salary or recurring income counts in every month it repeats.
 * - Settling an occurrence records its actual amount; cancelling it removes it
 *   from the totals.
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
    cycleHistory?: readonly PastCycle[];
}

export interface LedgerExpenseSource extends ChargeSchedule {
    id: string;
    description: string;
    paymentMethod: PaymentMethod;
    cardId: string | null;
    categoryId: string | null;
    /** A manual purchase linked to an imported one is represented by the imported one. */
    linkedTransactionId: string | null;
}

export interface LedgerTransactionSource {
    id: string;
    description: string;
    amountInCents: bigint;
    occurredAt: Date;
    cardId: string;
    categoryId: string | null;
    isFixed: boolean;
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
    installmentNumber: number;
    installmentCount: number;
    cardId: string | null;
    /** The invoice that pays it (card purchases), or null when it is settled on its own. */
    invoice: { cardId: string; period: string } | null;
    /** YYYY-MM month of its own occurrence record (settled on its own only). */
    occurrenceMonth: string | null;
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
    transactions: LedgerTransactionSource[];
    incomes: LedgerIncomeSource[];
    expenseAdjustments: LedgerAdjustment[];
    incomeAdjustments: LedgerAdjustment[];
    invoicePayments: LedgerInvoicePayment[];
}

export const MAX_LEDGER_MONTHS = 36;

type CycledLedgerCard = { closingDay: number; dueDay: number; cycleHistory?: readonly PastCycle[] };

function validDay(day: number | null): day is number {
    return day !== null && Number.isInteger(day) && day >= 1 && day <= 31;
}

function cycled(card: LedgerCard | undefined): CycledLedgerCard | null {
    if (!card || !validDay(card.closingDay) || !validDay(card.dueDay)) return null;
    return { closingDay: card.closingDay, dueDay: card.dueDay, cycleHistory: card.cycleHistory };
}

function invoiceDueDate(card: CycledLedgerCard, period: string) {
    const cycle = cycleForPeriod(card, period);
    return getInvoiceDueDate(period, cycle.closingDay, cycle.dueDay);
}

function effective(planned: bigint, adjustment: LedgerAdjustment | undefined) {
    const status = adjustment?.status ?? 'PENDING';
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

    return Array.from({ length: count }, (_, offset) => {
        const index = first + offset;
        const start = monthFromIndex(index);
        const period = periodKey(start);
        const expenses: LedgerExpense[] = [];

        for (const expense of input.expenses) {
            if (expense.linkedTransactionId) continue;
            const base = {
                sourceId: expense.id,
                description: expense.description,
                source: 'MANUAL' as const,
                paymentMethod: expense.paymentMethod,
                fixed: expense.type === 'FIXED',
                categoryId: expense.categoryId,
                cardId: expense.cardId,
            };
            const card =
                expense.paymentMethod === 'CREDIT' && expense.cardId ? cycled(cards.get(expense.cardId)) : null;

            if (card && expense.cardId) {
                // An invoice is due in its own month or the next: only these two can be due now.
                for (const invoicePeriod of [periodKey(monthFromIndex(index - 1)), period]) {
                    const charge = cardChargeInPeriod(card, expense, invoicePeriod);
                    if (!charge) continue;
                    const dueDate = invoiceDueDate(card, invoicePeriod);
                    if (monthIndex(dueDate) !== index) continue;
                    expenses.push({
                        ...base,
                        key: `expense:${expense.id}:${invoicePeriod}`,
                        amountInCents: charge.amountInCents,
                        effectiveAmountInCents: charge.amountInCents,
                        status: 'PENDING',
                        dueDate,
                        installmentNumber: charge.installmentNumber,
                        installmentCount: charge.installmentCount,
                        invoice: { cardId: expense.cardId, period: invoicePeriod },
                        occurrenceMonth: null,
                    });
                }
                continue;
            }

            const firstDue = chargeStart(expense);
            const chargeOffset = index - monthIndex(firstDue);
            const charge = chargeAt(expense, chargeOffset);
            if (!charge) continue;
            const adjustment = expenseAdjustments.get(adjustmentKey(expense.id, charge.scheduleMonth));
            expenses.push({
                ...base,
                key: `expense:${expense.id}:${period}`,
                amountInCents: charge.amountInCents,
                ...effective(charge.amountInCents, adjustment),
                dueDate: addMonthsClamped(firstDue, chargeOffset),
                installmentNumber: charge.installmentNumber,
                installmentCount: charge.installmentCount,
                invoice: null,
                occurrenceMonth: period,
            });
        }

        for (const transaction of input.transactions) {
            const card = cycled(cards.get(transaction.cardId));
            const invoicePeriod = card
                ? invoicePeriodFor(card, transaction.occurredAt)
                : periodKey(transaction.occurredAt);
            const dueDate = card ? invoiceDueDate(card, invoicePeriod) : transaction.occurredAt;
            if (monthIndex(dueDate) !== index) continue;
            expenses.push({
                key: `transaction:${transaction.id}`,
                sourceId: transaction.id,
                description: transaction.description,
                source: 'IMPORTED',
                paymentMethod: 'CREDIT',
                fixed: transaction.isFixed,
                categoryId: transaction.categoryId,
                cardId: transaction.cardId,
                amountInCents: transaction.amountInCents,
                effectiveAmountInCents: transaction.amountInCents,
                status: 'PENDING',
                dueDate,
                installmentNumber: 1,
                installmentCount: 1,
                invoice: { cardId: transaction.cardId, period: invoicePeriod },
                occurrenceMonth: null,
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
                description: income.description ?? (income.type === 'SALARY' ? 'Salário' : 'Entrada'),
                type: income.type,
                categoryId: income.categoryId,
                amountInCents: income.amountInCents,
                ...effective(income.amountInCents, incomeAdjustments.get(adjustmentKey(income.id, start))),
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
