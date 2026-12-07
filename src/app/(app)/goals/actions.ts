'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import type { FinancialGoal } from '@prisma/client';
import type { Movement } from './movement-item';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { runAction } from '@/lib/run-action';
import { recordGoalMovement } from '@/modules/goals/movements';
import { createFinancialGoal } from '@/modules/goals/service';

/*
 * Creating a goal or a movement returns the new record as plain data; the
 * form renders it with the page's item builders (./rows) right away (see
 * live-list). The revalidation still refreshes the goal totals. Arguments come
 * from the client: the services re-validate them with zod.
 */

export async function createGoalAction(input: unknown): Promise<ActionResult<FinancialGoal[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const goal = await createFinancialGoal(prisma, userId, input as Parameters<typeof createFinancialGoal>[2]);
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
