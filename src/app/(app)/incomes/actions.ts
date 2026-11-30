'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { runAction } from '@/lib/run-action';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { createIncome } from '@/modules/finance/service';

/** See expenses/actions.ts: one round trip for the mutation and the refreshed page. */
// Action arguments come from the client: createIncome re-validates them with zod.
export async function createIncomeAction(input: unknown): Promise<ActionResult> {
    return runAction(async () => {
        const userId = await requireCurrentUserId();
        await createIncome(prisma, userId, input as Parameters<typeof createIncome>[2]);
        revalidatePath('/incomes');
        revalidatePath('/');
    }, { invalidMessage: 'Invalid income' });
}
