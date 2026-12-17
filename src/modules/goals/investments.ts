import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { fundGoalsFromInvestments, type LinkedInvestment } from './linked';
import { createFinancialGoal } from './service';

type Database = Pick<PrismaClient, 'financialGoalInvestment' | 'investment'>;

/** The user's investments that a goal can use, with their latest balance. Archived ones only if `include`d. */
export async function listGoalInvestmentOptions(
    database: Pick<PrismaClient, 'investment'>,
    userId: string,
    include: readonly string[] = [],
): Promise<LinkedInvestment[]> {
    const investments = await database.investment.findMany({
        where: { userId, OR: [{ archivedAt: null }, { id: { in: [...include] } }] },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: {
            id: true,
            name: true,
            archivedAt: true,
            snapshots: {
                orderBy: [{ recordedAt: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { amountInCents: true },
            },
        },
    });
    return investments.map((investment) => ({
        id: investment.id,
        name: investment.name,
        archived: investment.archivedAt !== null,
        balanceInCents: investment.snapshots[0]?.amountInCents ?? null,
    }));
}

/** Every linked goal of the user: its saved amount from the investments and each one's share. */
export async function loadGoalFunding(database: Database, userId: string) {
    const links = await database.financialGoalInvestment.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { goalId: 'asc' }],
        select: { goalId: true, investmentId: true },
    });
    const investments = await listGoalInvestmentOptions(
        database,
        userId,
        links.map((link) => link.investmentId),
    );
    return {
        funding: fundGoalsFromInvestments(links, investments),
        /** Unarchived investments, for the link dialog. */
        options: investments.filter((investment) => !investment.archived),
    };
}

const idsSchema = z.array(z.string().trim().min(1).max(64)).max(100);

/**
 * Replaces the investments that fund a goal. Links that stay keep their date
 * (it orders the split of extra cents); an empty list makes the goal manual
 * again, with the amount it had before. New links take unarchived investments
 * of the same user only.
 */
export async function setGoalInvestments(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    goalId: string,
    input: unknown,
) {
    if (!userId.trim() || !goalId.trim()) throw new Error('Authenticated user and goal are required');
    return database.$transaction((transaction) => replaceLinks(transaction, userId, goalId, input));
}

/**
 * Creates a goal already linked to investments, or neither: a refused link
 * leaves no goal behind. Returns the goal and, when linked, its funding.
 */
export async function createGoalWithInvestments(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    input: Parameters<typeof createFinancialGoal>[2],
    investmentIds: unknown,
) {
    return database.$transaction(async (transaction) => {
        const goal = await createFinancialGoal(transaction, userId, input);
        const ids = await replaceLinks(transaction, userId, goal.id, investmentIds);
        if (!ids.length) return goal;
        const { funding } = await loadGoalFunding(transaction, userId);
        return { ...goal, funding: funding.get(goal.id) };
    });
}

async function replaceLinks(transaction: Prisma.TransactionClient, userId: string, goalId: string, input: unknown) {
    const ids = [...new Set(idsSchema.parse(input))];
    const goal = await transaction.financialGoal.findFirst({ where: { id: goalId, userId }, select: { id: true } });
    if (!goal) throw new NotFoundError('Goal not found');
    const current = await transaction.financialGoalInvestment.findMany({
        where: { goalId, userId },
        select: { investmentId: true },
    });
    const kept = new Set(current.map((link) => link.investmentId));
    const added = ids.filter((id) => !kept.has(id));
    const valid = await transaction.investment.count({
        where: { userId, archivedAt: null, id: { in: added } },
    });
    if (valid !== added.length) throw new ValidationError('Invalid goal investments');
    await transaction.financialGoalInvestment.deleteMany({
        where: { goalId, userId, investmentId: { notIn: ids } },
    });
    if (added.length)
        await transaction.financialGoalInvestment.createMany({
            data: added.map((investmentId) => ({ goalId, investmentId, userId })),
        });
    return ids;
}
