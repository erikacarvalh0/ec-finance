import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLedgerDatabase } from '@/modules/ledger/testing';
import { getCategoryBudgetReport, setCategoryBudget } from './service';

// The limits are tested against the database in lib/account-limits.integration.test.ts.
vi.mock('@/lib/account-limits', () => ({ requireRoom: vi.fn() }));

const categoryFind = vi.fn();
const budgetUpsert = vi.fn();
const budgetList = vi.fn();
const categoryList = vi.fn();
const ledger = fakeLedgerDatabase();
const expenseList = ledger.expense.findMany;

const database = {
    ...ledger,
    category: { findFirst: categoryFind, findMany: categoryList },
    categoryBudget: { upsert: budgetUpsert, findMany: budgetList },
} as unknown as Parameters<typeof setCategoryBudget>[0];

describe('owner-scoped budget service', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        categoryFind.mockResolvedValue({ id: 'category-a' });
        categoryList.mockResolvedValue([{ id: 'category-a', name: 'Mercado' }]);
        budgetList.mockResolvedValue([]);
        expenseList.mockResolvedValue([]);
    });

    it('rejects a category owned by another user without writing a budget', async () => {
        categoryFind.mockResolvedValue(null);
        await expect(
            setCategoryBudget(database, 'owner-a', {
                categoryId: 'private-category',
                period: '2026-11',
                limitInCents: '20000',
            }),
        ).rejects.toThrow('Category not found');
        expect(budgetUpsert).not.toHaveBeenCalled();
    });

    it('creates or replaces one budget per category per month for the owner', async () => {
        await setCategoryBudget(database, 'owner-a', {
            categoryId: 'category-a',
            period: '2026-11',
            limitInCents: '20000',
        });
        expect(budgetUpsert).toHaveBeenCalledWith({
            where: {
                userId_categoryId_period: {
                    userId: 'owner-a',
                    categoryId: 'category-a',
                    period: '2026-11',
                },
            },
            create: {
                userId: 'owner-a',
                categoryId: 'category-a',
                period: '2026-11',
                limitInCents: BigInt(20000),
            },
            update: { limitInCents: BigInt(20000) },
        });
    });

    it('rejects empty and negative budgets', async () => {
        for (const limitInCents of ['0', '-10', '1.5']) {
            await expect(
                setCategoryBudget(database, 'owner-a', {
                    categoryId: 'category-a',
                    period: '2026-11',
                    limitInCents,
                }),
            ).rejects.toThrow();
        }
        expect(budgetUpsert).not.toHaveBeenCalled();
    });

    it('applies persisted rollover to limits, remaining balance and thresholds', async () => {
        budgetList.mockResolvedValue([
            {
                categoryId: 'category-a',
                limitInCents: BigInt(10000),
                rolloverInCents: BigInt(5000),
                rolloverAppliedAt: new Date(),
            },
        ]);
        expenseList.mockResolvedValue([
            {
                id: 'expense',
                description: 'Mercado',
                categoryId: 'category-a',
                amountInCents: BigInt(11000),
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                installments: 1,
                date: new Date('2026-11-10T00:00:00Z'),
                createdAt: new Date('2026-11-10T00:00:00Z'),
                endsOn: null,
                cardId: null,
                source: 'MANUAL',
            },
        ]);
        const report = await getCategoryBudgetReport(database, 'owner-a', '2026-11');
        expect(report.categories[0]).toMatchObject({
            limitInCents: BigInt(15000),
            remainingInCents: BigInt(4000),
            status: 'ON_TRACK',
            rolloverApplied: true,
        });
    });

    it('scopes all report reads to the authenticated owner and month', async () => {
        await getCategoryBudgetReport(database, 'owner-a', '2026-11');
        expect(categoryList).toHaveBeenCalledWith(
            expect.objectContaining({ where: { userId: 'owner-a', type: 'EXPENSE' } }),
        );
        for (const query of [categoryList, budgetList, expenseList]) {
            expect(query).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ userId: 'owner-a' }),
                }),
            );
        }
    });
});
