import { currentMonth } from '@/lib/local-date';
import { parseExpenseArchiveView } from '@/modules/expenses/archive-view';

export type ExpensesSearchParams = {
    type?: string;
    paymentMethod?: string;
    search?: string;
    cursor?: string;
    view?: string;
    month?: string;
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
    const month =
        typeof query.month === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(query.month) ? query.month : undefined;
    const categoryId =
        typeof query.categoryId === 'string' ? query.categoryId.trim().slice(0, 200) || undefined : undefined;
    return {
        filters: {
            type: pick(TYPES, query.type),
            paymentMethod: pick(PAYMENT_METHODS, query.paymentMethod),
            search: (typeof query.search === 'string' ? query.search : '').trim().slice(0, 100),
            status: pick(STATUSES, query.status),
            month,
            categoryId,
        },
        /** Month shown in the table: the one in the URL, or the current one. */
        selectedMonth: month ?? currentMonth(),
        archiveRequested: parseExpenseArchiveView(query.view),
    };
}

export function expensesViewFromSearch(search: string) {
    return parseExpensesView(Object.fromEntries(new URLSearchParams(search)) as ExpensesSearchParams);
}
