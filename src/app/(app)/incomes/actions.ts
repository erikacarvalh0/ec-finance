'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { runAction } from '@/lib/run-action';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { createIncome } from '@/modules/finance/service';
import { listCategories } from '@/modules/categories/service';
import { incomeHistoryWhere } from '@/modules/income/paged-history';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import type { RowData } from '@/components/live-list';
import { incomeRowData } from './rows';
import { incomesViewFromSearch } from './view';

/**
 * Row of a just-created income for the view the user is on (`search` is the
 * page's query string), so the form shows it without waiting for the page to
 * re-render. Newest incomes come first, so it only belongs to page 1; the
 * page's own filter decides the rest.
 */
async function newIncomeRows(userId: string, id: string, search: string): Promise<RowData<IncomeHistoryRow>[]> {
    const { filters, archiveRequested } = incomesViewFromSearch(search);
    if (archiveRequested || Number(filters.page ?? 1) > 1) return [];
    try {
        const [incomes, categories] = await Promise.all([
            prisma.income.findMany({ where: { AND: [incomeHistoryWhere(userId, { ...filters, archived: false }), { id }] } }),
            listCategories(prisma, userId, 'INCOME'),
        ]);
        return incomes.map(income => incomeRowData(income, categories));
    } catch {
        // The income is saved; the page re-render will still show it.
        return [];
    }
}

/** See expenses/actions.ts: one round trip for the mutation and the refreshed page. */
// Action arguments come from the client: createIncome re-validates them with zod.
export async function createIncomeAction(input: unknown, search = ''): Promise<ActionResult<RowData<IncomeHistoryRow>[]>> {
    return runAction(async () => {
        const userId = await requireCurrentUserId();
        const income = await createIncome(prisma, userId, input as Parameters<typeof createIncome>[2]);
        revalidatePath('/incomes');
        revalidatePath('/');
        return newIncomeRows(userId, income.id, typeof search === 'string' ? search : '');
    }, { invalidMessage: 'Invalid income' });
}
