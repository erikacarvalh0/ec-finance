import { beforeEach, describe, expect, it, vi } from 'vitest';

const forecast = vi.fn(async () => []);
const ledger = vi.fn(async () => [{ expenses: [], incomes: [] }]);
const budget = vi.fn(async () => ({ categories: [] }));

vi.mock('@/lib/prisma', () => ({ prisma: { tag: 'prisma', creditCard: { findMany: vi.fn(async () => []) } } }));
vi.mock('@/modules/forecast/repository', () => ({ getUserCashflowForecast: forecast }));
vi.mock('@/modules/ledger/repository', () => ({ getUserLedger: ledger }));
vi.mock('@/modules/budgets/service', () => ({ getCategoryBudgetReport: budget }));
vi.mock('@/modules/categories/management', () => ({ listManagedCategories: vi.fn() }));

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
        expect(forecast).toHaveBeenCalledWith(
            expect.objectContaining({ tag: 'prisma' }),
            'user-a',
            new Date('2026-11-01T00:00:00Z'),
            6,
        );
    });

    it('loads the 7 months up to today for overdue totals, across year boundaries', async () => {
        await queries.loadRecentMonths('user-a', 2026, 3);
        expect(forecast).toHaveBeenCalledWith(
            expect.objectContaining({ tag: 'prisma' }),
            'user-a',
            new Date('2025-09-01T00:00:00Z'),
            7,
        );
    });

    it('passes the period key to the budget report and builds fixed expenses from the month ledger', async () => {
        await queries.loadBudgetReport('user-a', 2026, 4);
        expect(await queries.loadFixedExpenses('user-a', 2026, 4)).toMatchObject({ count: 0 });
        expect(budget).toHaveBeenCalledWith(expect.objectContaining({ tag: 'prisma' }), 'user-a', '2026-04');
        expect(ledger).toHaveBeenCalledWith(
            expect.objectContaining({ tag: 'prisma' }),
            'user-a',
            new Date('2026-04-01T00:00:00Z'),
            1,
        );
    });
});
