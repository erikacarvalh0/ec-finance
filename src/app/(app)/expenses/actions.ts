'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { runAction } from '@/lib/run-action';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { ValidationError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { updateOwnedExpense } from '@/modules/finance/edit-record';
import { createExpense } from '@/modules/finance/service';
import { listExpenseTableRecords } from '@/modules/expenses/table-history';
import type { ExpenseTableRow } from '@/components/ExpenseTable';
import type { RowData } from '@/components/live-list';
import { listCategories } from '@/modules/categories/service';
import { expenseRowData } from './rows';
import { expensesViewFromSearch } from './view';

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

/**
 * History rows of a just-created expense for the view the user is on (`search`
 * is the page's query string), so the form can show it without waiting for the
 * page to re-render. Runs the page's own query narrowed to that id: if the
 * expense does not match the current filters/month, there are no rows.
 */
async function newExpenseRows(userId: string, id: string, search: string): Promise<RowData<ExpenseTableRow>[]> {
    const { filters, selectedMonth, archiveRequested } = expensesViewFromSearch(search);
    if (archiveRequested) return [];
    try {
        const [records, categories] = await Promise.all([
            listExpenseTableRecords(prisma, userId, { ...filters, month: selectedMonth, archived: false }, { ids: [id] }),
            listCategories(prisma, userId),
        ]);
        return records.flatMap(record => expenseRowData(record, { month: selectedMonth, status: filters.status, categories }));
    } catch {
        // The expense is saved; the page re-render will still show it.
        return [];
    }
}

export async function createExpenseAction(input: unknown, search = ''): Promise<ActionResult<RowData<ExpenseTableRow>[]>> {
    return runAction(async () => {
        const userId = await requireCurrentUserId();
        const expense = await createExpense(prisma, userId, input as CreateExpenseInput);
        revalidateExpenseViews();
        return newExpenseRows(userId, expense.id, typeof search === 'string' ? search : '');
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
