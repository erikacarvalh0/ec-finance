'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import type { FinancialGoal } from '@prisma/client';
import type { Movement } from './movement-item';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { runAction } from '@/lib/run-action';
import { recordGoalMovement } from '@/modules/goals/movements';
import { createGoalWithInvestments, setGoalInvestments } from '@/modules/goals/investments';
import type { GoalFunding } from '@/modules/goals/linked';

/*
 * Creating a goal or a movement returns the new record as plain data; the
 * form renders it with the page's item builders (./rows) right away (see
 * live-list). The revalidation still refreshes the goal totals. Arguments come
 * from the client: the services re-validate them with zod.
 */

export async function createGoalAction(
    input: unknown,
    investmentIds: unknown = [],
): Promise<ActionResult<(FinancialGoal & { funding?: GoalFunding })[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const goal = await createGoalWithInvestments(
                prisma,
                userId,
                input as Parameters<typeof createGoalWithInvestments>[2],
                investmentIds,
            );
            revalidatePath('/goals');
            return [goal];
        },
        { invalidMessage: 'Invalid goal' },
    );
}

export async function addGoalMovementAction(goalId: string, input: unknown): Promise<ActionResult<Movement[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const movement = await recordGoalMovement(
                prisma,
                userId,
                String(goalId),
                input as Parameters<typeof recordGoalMovement>[3],
            );
            revalidatePath('/goals');
            return [
                {
                    id: movement.id,
                    type: movement.type,
                    amountInCents: movement.amountInCents,
                    createdAt: movement.createdAt,
                },
            ];
        },
        { invalidMessage: 'Invalid goal movement' },
    );
}

/**
 * Chooses the investments that fund a goal. Changing one goal's links changes
 * the split of the investments it shares with other goals, so the page reloads
 * every goal from the server (revalidation) instead of answering one row.
 */
export async function setGoalInvestmentsAction(
    goalId: string,
    investmentIds: unknown,
): Promise<ActionResult<string[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const ids = await setGoalInvestments(prisma, userId, String(goalId), investmentIds);
            revalidatePath('/goals');
            return ids;
        },
        { invalidMessage: 'Invalid goal investments' },
    );
}
