import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { listManagedCategories } from '@/modules/categories/management';
import { previewFixedExpenses, previewGoals } from '@/modules/finance/dashboard-previews';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { loadGoalFunding } from '@/modules/goals/investments';
import { listFinancialGoals } from '@/modules/goals/service';
import { getUserLedger } from '@/modules/ledger/repository';
import { summarizeLedgerIndicators } from '@/modules/reports/financial-indicators';

/**
 * Dashboard data loaders. Each one is wrapped in React `cache`, so sections
 * that stream independently (and may need the same data) share one query per
 * request. Arguments are primitives because `cache` compares them by identity.
 * Every figure of the selected month comes from its ledger (see modules/ledger).
 */

export type DashboardScope = { userId: string; year: number; month: number };

export function monthStart(year: number, month: number): Date {
    return new Date(Date.UTC(year, month - 1, 1));
}

export function periodKey(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}`;
}

/** Every income and expense of the selected month, on a cash basis. */
export const loadLedgerMonth = cache(async (userId: string, year: number, month: number) => {
    const [ledger] = await getUserLedger(prisma, userId, monthStart(year, month), 1);
    return ledger;
});

const loadCategoryColors = cache((userId: string) =>
    prisma.category.findMany({ where: { userId }, select: { id: true, name: true, color: true, type: true } }),
);

export const loadFixedExpenses = cache(async (userId: string, year: number, month: number) =>
    previewFixedExpenses((await loadLedgerMonth(userId, year, month)).expenses),
);

/** The goals as they are today, with their saved amount (by hand or from investments). */
export const loadGoals = cache(async (userId: string) => {
    const [goals, { funding }] = await Promise.all([
        listFinancialGoals(prisma, userId),
        loadGoalFunding(prisma, userId),
    ]);
    return previewGoals(goals, funding);
});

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

export const loadIndicators = cache(async (userId: string, year: number, month: number) => {
    const [ledger, categories] = await Promise.all([loadLedgerMonth(userId, year, month), loadCategoryColors(userId)]);
    return summarizeLedgerIndicators(ledger, categories);
});
