import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { listManagedCategories } from '@/modules/categories/management';
import { getDashboardCardPurchases } from '@/modules/finance/dashboard-previews';
import { getMonthlyFixedExpenses } from '@/modules/finance/monthly';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { getFinancialIndicators } from '@/modules/reports/financial-indicators';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';

/**
 * Dashboard data loaders. Each one is wrapped in React `cache`, so sections
 * that stream independently (and may need the same data) share one query per
 * request. Arguments are primitives because `cache` compares them by identity.
 */

export type DashboardScope = { userId: string; year: number; month: number };

export function monthStart(year: number, month: number): Date {
    return new Date(Date.UTC(year, month - 1, 1));
}

export function periodKey(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}`;
}

export const loadFixedExpenses = cache((userId: string, year: number, month: number) =>
    getMonthlyFixedExpenses(prisma, userId, year, month),
);

export const loadCardPurchases = cache((userId: string, year: number, month: number) =>
    getDashboardCardPurchases(prisma, userId, monthStart(year, month)),
);

export const loadForecast = cache((userId: string, year: number, month: number) =>
    getUserCashflowForecast(prisma, userId, monthStart(year, month), 6),
);

/** The last 7 months up to today (independent of the selected month), for overdue totals. */
export const loadRecentMonths = cache((userId: string, todayYear: number, todayMonth: number) =>
    getUserCashflowForecast(prisma, userId, monthStart(todayYear, todayMonth - 6), 7),
);

export const loadBudgetReport = cache((userId: string, year: number, month: number) =>
    getCategoryBudgetReport(prisma, userId, periodKey(year, month)),
);

export const loadCategoryMetadata = cache((userId: string) => listManagedCategories(prisma, userId));

export const loadIndicators = cache((userId: string, year: number, month: number) =>
    getFinancialIndicators(prisma, userId, monthStart(year, month)),
);

export const loadRecordedMonth = cache((userId: string, year: number, month: number) =>
    getUserMonthlyCashflowReport(prisma, userId, monthStart(year, month), 1),
);
