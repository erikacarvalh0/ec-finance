import { parseIncomeArchiveView } from '@/modules/income/archive-view';
import type { HistoryQuery } from '@/modules/income/paged-history';
import { parseMonthRange } from '@/lib/month-range';

export type IncomesSearchParams = {
    type?: string;
    search?: string;
    page?: string;
    size?: string;
    period?: string;
    month?: string;
    from?: string;
    to?: string;
    categoryId?: string;
    view?: string;
};

const TYPES = ['RECURRING', 'OTHER'] as const;

/** The incomes history view described by the URL (shared by the page and the create action). */
export function parseIncomesView(params: IncomesSearchParams) {
    const range = parseMonthRange(params);
    const filters: Omit<HistoryQuery, 'archived'> = {
        type: TYPES.find((type) => type === params.type),
        search: (typeof params.search === 'string' ? params.search : '').slice(0, 100).trim(),
        month: range.from,
        ...(range.option ? { until: range.to } : {}),
        categoryId: typeof params.categoryId === 'string' ? params.categoryId.slice(0, 200) : undefined,
        page: typeof params.page === 'string' ? params.page : undefined,
        size: typeof params.size === 'string' ? params.size : undefined,
    };
    return { filters, range, archiveRequested: parseIncomeArchiveView(params.view) };
}

export function incomesViewFromSearch(search: string) {
    return parseIncomesView(Object.fromEntries(new URLSearchParams(search)) as IncomesSearchParams);
}
