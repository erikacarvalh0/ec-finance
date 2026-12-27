import type { PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import {
    expenseWithEndSchema,
    incomeInputSchema,
    investmentInputSchema,
    investmentSnapshotInputSchema,
} from './validation';
import { NotFoundError } from '@/lib/errors';
import { requireRoom } from '@/lib/account-limits';
import { parseCents } from '@/lib/money';
import { utcDate } from '@/lib/period';
import { requireOwnedCard } from '@/modules/cards/ownership';
import { requireOwnedCategory } from '@/modules/categories/ownership';

export type FinanceDatabase = Pick<
    PrismaClient,
    'expense' | 'income' | 'investment' | 'investmentSnapshot' | 'investmentCashflow' | 'creditCard' | 'category'
>;

function requireOwner(userId: string): void {
    if (!userId.trim()) {
        throw new Error('Authenticated user ID is required');
    }
}

export async function createExpense(
    database: FinanceDatabase,
    userId: string,
    input: z.input<typeof expenseWithEndSchema>,
) {
    requireOwner(userId);
    const data = expenseWithEndSchema.parse(input);

    if (data.cardId) {
        await requireOwnedCard(database, userId, data.cardId);
    }

    if (data.categoryId) {
        await requireOwnedCategory(database, userId, data.categoryId, 'EXPENSE');
    }

    await requireRoom(database, userId, 'expense');
    return database.expense.create({
        data: {
            userId,
            description: data.description,
            amountInCents: parseCents(data.amountInCents),
            paymentMethod: data.paymentMethod,
            type: data.type,
            date: data.date ? utcDate(data.date) : null,
            installments: data.installments,
            ...(data.endsOn ? { endsOn: utcDate(data.endsOn) } : {}),
            ...(data.cardId ? { cardId: data.cardId } : {}),
            ...(data.categoryId ? { categoryId: data.categoryId } : {}),
        },
    });
}

export async function createIncome(
    database: FinanceDatabase,
    userId: string,
    input: z.input<typeof incomeInputSchema>,
) {
    requireOwner(userId);
    const data = incomeInputSchema.parse(input);

    if (data.categoryId) await requireOwnedCategory(database, userId, data.categoryId, 'INCOME');

    await requireRoom(database, userId, 'income');
    return database.income.create({
        data: {
            userId,
            type: data.type,
            amountInCents: parseCents(data.amountInCents),
            ...(data.categoryId ? { categoryId: data.categoryId } : {}),
            responsible: data.type === 'RECURRING' ? (data.responsible ?? null) : null,
            description: data.description ?? null,
            date: data.date ? utcDate(data.date) : null,
            endsOn: data.type === 'RECURRING' && data.endsOn ? utcDate(data.endsOn) : null,
        },
    });
}

export async function createInvestment(
    database: FinanceDatabase,
    userId: string,
    input: z.input<typeof investmentInputSchema>,
) {
    requireOwner(userId);
    const data = investmentInputSchema.parse(input);

    await requireRoom(database, userId, 'investment');
    return database.investment.create({
        data: {
            userId,
            name: data.name,
            ...(data.type ? { type: data.type } : {}),
            ...(data.institution ? { institution: data.institution } : {}),
            ...(data.product ? { product: data.product } : {}),
            ...(data.appliedAt ? { appliedAt: utcDate(data.appliedAt) } : {}),
            ...(data.maturityAt ? { maturityAt: utcDate(data.maturityAt) } : {}),
            ...(data.contractedRate ? { contractedRate: data.contractedRate } : {}),
            ...(data.amountInCents && data.appliedAt
                ? {
                      snapshots: {
                          create: {
                              amountInCents: parseCents(data.amountInCents),
                              recordedAt: utcDate(data.appliedAt),
                          },
                      },
                  }
                : {}),
        },
    });
}

export async function addInvestmentSnapshot(
    database: FinanceDatabase,
    userId: string,
    investmentId: string,
    input: z.input<typeof investmentSnapshotInputSchema>,
) {
    requireOwner(userId);
    const data = investmentSnapshotInputSchema.parse(input);
    const investment = await database.investment.findFirst({
        where: {
            id: investmentId,
            userId,
        },
        select: {
            id: true,
        },
    });

    if (!investment) {
        throw new NotFoundError('Investment not found');
    }

    await requireRoom(database, userId, 'investmentSnapshot');
    return database.investmentSnapshot.create({
        data: {
            userId,
            investmentId,
            amountInCents: parseCents(data.amountInCents),
            recordedAt: utcDate(data.recordedAt),
        },
    });
}

export async function listExpenses(database: FinanceDatabase, userId: string) {
    requireOwner(userId);

    return database.expense.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
    });
}

export async function listIncomes(database: FinanceDatabase, userId: string) {
    requireOwner(userId);

    return database.income.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
    });
}

export async function listInvestments(database: FinanceDatabase, userId: string) {
    requireOwner(userId);

    return database.investment.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
            snapshots: {
                orderBy: [{ recordedAt: 'asc' }, { createdAt: 'asc' }],
            },
            cashflows: {
                orderBy: [{ occurredAt: 'asc' }, { createdAt: 'asc' }],
            },
        },
    });
}
