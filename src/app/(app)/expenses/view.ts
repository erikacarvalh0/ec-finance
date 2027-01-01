import { monthInRange, parseMonthRange } from '@/lib/month-range';
import { parseExpenseArchiveView } from '@/modules/expenses/archive-view';

export type ExpensesSearchParams = {
    type?: string;
    paymentMethod?: string;
    search?: string;
    cursor?: string;
    view?: string;
    period?: string;
    month?: string;
    from?: string;
    to?: string;
    categoryId?: string;
    status?: string;
};

const TYPES = ['FIXED', 'VARIABLE'] as const;
const PAYMENT_METHODS = ['PIX', 'CREDIT', 'DEBIT', 'AUTOMATIC_DEBIT', 'OTHER'] as const;
const STATUSES = ['PENDING', 'SETTLED', 'CANCELED'] as const;
const pick = <T extends string>(options: readonly T[], value: unknown) => options.find((option) => option === value);

/**
 * The expenses history view described by the URL. Shared by the page and the
 * create action, so a new expense is shown only when it belongs to the view
 * the user is looking at.
 */
export function parseExpensesView(query: ExpensesSearchParams) {
    const range = parseMonthRange(query);
    const categoryId =
        typeof query.categoryId === 'string' ? query.categoryId.trim().slice(0, 200) || undefined : undefined;
    return {
        filters: {
            type: pick(TYPES, query.type),
            paymentMethod: pick(PAYMENT_METHODS, query.paymentMethod),
            search: (typeof query.search === 'string' ? query.search : '').trim().slice(0, 100),
            status: pick(STATUSES, query.status),
            month: range.from,
            ...(range.option ? { until: range.to } : {}),
            categoryId,
        },
        /** The months shown in the table: the ones in the URL, or the current one. */
        range,
        /** The month on screen, for what applies to a single one (e.g. a new expense's date). */
        selectedMonth: range.option ? monthInRange(range) : range.from,
        archiveRequested: parseExpenseArchiveView(query.view),
    };
}

export function expensesViewFromSearch(search: string) {
    return parseExpensesView(Object.fromEntries(new URLSearchParams(search)) as ExpensesSearchParams);
}
