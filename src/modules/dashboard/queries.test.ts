import { beforeEach, describe, expect, it, vi } from 'vitest';

const forecast = vi.fn(async () => []);
const fixed = vi.fn(async () => ({ totalInCents: BigInt(0) }));
const budget = vi.fn(async () => ({ categories: [] }));

vi.mock('@/lib/prisma', () => ({ prisma: { tag: 'prisma' } }));
vi.mock('@/modules/forecast/repository', () => ({ getUserCashflowForecast: forecast }));
vi.mock('@/modules/finance/monthly', () => ({ getMonthlyFixedExpenses: fixed }));
vi.mock('@/modules/budgets/service', () => ({ getCategoryBudgetReport: budget }));
vi.mock('@/modules/categories/management', () => ({ listManagedCategories: vi.fn() }));
vi.mock('@/modules/finance/dashboard-previews', () => ({ getDashboardCardPurchases: vi.fn() }));
vi.mock('@/modules/reports/financial-indicators', () => ({ getFinancialIndicators: vi.fn() }));
vi.mock('@/modules/reports/monthly', () => ({ getUserMonthlyCashflowReport: vi.fn() }));

const queries = await import('./queries');

describe('dashboard queries', () => {
    beforeEach(() => vi.clearAllMocks());

    it('builds UTC month starts and period keys', () => {
        expect(queries.monthStart(2026, 3).toISOString()).toBe('2026-03-01T00:00:00.000Z');
        expect(queries.monthStart(2026, -2).toISOString()).toBe('2025-10-01T00:00:00.000Z');
        expect(queries.periodKey(2026, 3)).toBe('2026-03');
    });

    it('loads a 6-month forecast starting at the selected month', async () => {
        await queries.loadForecast('user-a', 2026, 11);
        expect(forecast).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', new Date('2026-11-01T00:00:00Z'), 6);
    });

    it('loads the 7 months up to today for overdue totals, across year boundaries', async () => {
        await queries.loadRecentMonths('user-a', 2026, 3);
        expect(forecast).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', new Date('2025-09-01T00:00:00Z'), 7);
    });

    it('passes the period key to the budget report and year/month to fixed expenses', async () => {
        await queries.loadBudgetReport('user-a', 2026, 4);
        await queries.loadFixedExpenses('user-a', 2026, 4);
        expect(budget).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', '2026-04');
        expect(fixed).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', 2026, 4);
    });
});
