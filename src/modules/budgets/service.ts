import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { monthBounds, summarizeCategoryBudgets } from './calculations';
import { getUserLedger, type LedgerDatabase } from '@/modules/ledger/repository';
import { requireRoom } from '@/lib/account-limits';
import { parseCents } from '@/lib/money';
import { requireOwnedCategory } from '@/modules/categories/ownership';
import { PERIOD } from '@/lib/period';

export type BudgetDatabase = Pick<PrismaClient, 'category' | 'categoryBudget'> & LedgerDatabase;

const budgetSchema = z.object({
    categoryId: z.string().trim().min(1),
    period: z.string().regex(PERIOD),
    limitInCents: z
        .string()
        .regex(/^[1-9][0-9]*$/)
        .max(18),
});

export async function setCategoryBudget(database: BudgetDatabase, userId: string, input: z.input<typeof budgetSchema>) {
    if (!userId.trim()) {
        throw new Error('Authenticated user is required');
    }

    const parsed = budgetSchema.parse(input);
    monthBounds(parsed.period);
    const limitInCents = parseCents(parsed.limitInCents);

    await requireOwnedCategory(database, userId, parsed.categoryId, 'EXPENSE');

    await requireRoom(database, userId, 'categoryBudget');
    return database.categoryBudget.upsert({
        where: {
            userId_categoryId_period: {
                userId,
                categoryId: parsed.categoryId,
                period: parsed.period,
            },
        },
        create: {
            userId,
            categoryId: parsed.categoryId,
            period: parsed.period,
            limitInCents,
        },
        update: { limitInCents },
    });
}

export async function getCategoryBudgetReport(database: BudgetDatabase, userId: string, period: string) {
    if (!userId.trim()) {
        throw new Error('Authenticated user is required');
    }

    const { start } = monthBounds(period);
    const [categories, budgets, [ledger]] = await Promise.all([
        database.category.findMany({
            where: { userId, type: 'EXPENSE' },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        }),
        database.categoryBudget.findMany({
            where: { userId, period },
            select: { categoryId: true, limitInCents: true, rolloverInCents: true, rolloverAppliedAt: true },
        }),
        // The month's spending is the ledger's: card purchases in the month their invoice is due.
        getUserLedger(database, userId, start, 1),
    ]);

    return {
        period,
        categories: summarizeCategoryBudgets({
            categories,
            budgets: budgets.map((budget) => ({
                ...budget,
                limitInCents: budget.limitInCents + (budget.rolloverInCents ?? BigInt(0)),
            })),
            expenses: ledger.expenses.map((expense) => ({
                categoryId: expense.categoryId,
                amountInCents: expense.effectiveAmountInCents,
            })),
        }).map((row) => ({
            ...row,
            rolloverApplied: budgets.some(
                (budget) => budget.categoryId === row.categoryId && budget.rolloverAppliedAt != null,
            ),
        })),
    };
}
