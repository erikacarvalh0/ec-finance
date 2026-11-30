'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { runAction } from '@/lib/run-action';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { ValidationError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { updateOwnedExpense } from '@/modules/finance/edit-record';
import { createExpense } from '@/modules/finance/service';

/*
 * Server Actions for the expense dialog. Unlike `fetch` + `router.refresh()`
 * (two round trips), an action returns the revalidated page in the same
 * response, so the list is already up to date when the dialog closes.
 * The REST routes in /api/expenses stay for other clients and tests.
 */

function revalidateExpenseViews() {
    revalidatePath('/expenses');
    revalidatePath('/');
}

// Inputs are re-validated by the services' zod schemas: action arguments
// come from the client and are untrusted.
type CreateExpenseInput = Parameters<typeof createExpense>[2];
type UpdateExpenseInput = Parameters<typeof updateOwnedExpense>[3];

export async function createExpenseAction(input: unknown): Promise<ActionResult> {
    return runAction(async () => {
        const userId = await requireCurrentUserId();
        await createExpense(prisma, userId, input as CreateExpenseInput);
        revalidateExpenseViews();
    }, { invalidMessage: 'Invalid expense' });
}

export async function updateExpenseAction(id: string, input: unknown): Promise<ActionResult> {
    return runAction(async () => {
        const userId = await requireCurrentUserId();
        if (typeof id !== 'string' || !id.trim()) throw new ValidationError('Invalid expense id');
        await updateOwnedExpense(prisma, userId, id, input as UpdateExpenseInput);
        revalidateExpenseViews();
    }, { invalidMessage: 'Invalid expense update' });
}
