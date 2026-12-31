'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { runAction } from '@/lib/run-action';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { createIncome } from '@/modules/finance/service';
import { changeOwnedIncomeFrom, updateOwnedIncome } from '@/modules/finance/edit-record';
import { ValidationError } from '@/lib/errors';
import { listCategories } from '@/modules/categories/service';
import { incomeHistoryEntries, incomeHistoryInclude, incomeHistoryWhere } from '@/modules/income/paged-history';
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
async function incomeRows(
    userId: string,
    id: string,
    search: string,
    archived: boolean,
): Promise<RowData<IncomeHistoryRow>[]> {
    const { filters } = incomesViewFromSearch(search);
    const [incomes, categories] = await Promise.all([
        prisma.income.findMany({
            where: { AND: [incomeHistoryWhere(userId, { ...filters, archived }), { id }] },
            include: incomeHistoryInclude,
        }),
        listCategories(prisma, userId, 'INCOME'),
    ]);
    return incomeHistoryEntries(incomes, filters).map((entry) => incomeRowData(entry, categories));
}

async function newIncomeRows(userId: string, id: string, search: string): Promise<RowData<IncomeHistoryRow>[]> {
    const { filters, archiveRequested } = incomesViewFromSearch(search);
    if (archiveRequested || Number(filters.page ?? 1) > 1) return [];
    try {
        return await incomeRows(userId, id, search, false);
    } catch {
        // The income is saved; the page re-render will still show it.
        return [];
    }
}

/** See expenses/actions.ts: one round trip for the mutation and the refreshed page. */
// Action arguments come from the client: createIncome re-validates them with zod.
export async function createIncomeAction(
    input: unknown,
    search = '',
): Promise<ActionResult<RowData<IncomeHistoryRow>[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const income = await createIncome(prisma, userId, input as Parameters<typeof createIncome>[2]);
            revalidatePath('/incomes');
            revalidatePath('/');
            return newIncomeRows(userId, income.id, typeof search === 'string' ? search : '');
        },
        { invalidMessage: 'Invalid income' },
    );
}

/**
 * Returns the edited income's row for the view the user is on (none when it no
 * longer matches the filters), or null when it could not be built: the form
 * then leaves the list to the page re-render. Editing keeps it active or
 * archived, so it stays in the list it was in. A change from a date on
 * (`effectiveFrom`) also returns the row of the income it creates, first.
 */
export async function updateIncomeAction(
    id: string,
    input: unknown,
    search = '',
): Promise<ActionResult<RowData<IncomeHistoryRow>[] | null>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            if (typeof id !== 'string' || !id.trim()) throw new ValidationError('Invalid income id');
            // `effectiveFrom`: a recurring income changes from that date on (a raise) and keeps its past months.
            const { effectiveFrom, ...fields } = (input ?? {}) as { effectiveFrom?: unknown } & Record<string, unknown>;
            const edit = fields as Parameters<typeof updateOwnedIncome>[3];
            const { income, createdId } =
                typeof effectiveFrom === 'string' && effectiveFrom
                    ? await changeOwnedIncomeFrom(prisma, userId, id, edit, effectiveFrom)
                    : { income: await updateOwnedIncome(prisma, userId, id, edit), createdId: null };
            revalidatePath('/incomes');
            revalidatePath('/');
            revalidatePath('/forecast');
            try {
                const view = typeof search === 'string' ? search : '';
                const archived = income.archivedAt !== null;
                return [
                    ...(createdId ? await incomeRows(userId, createdId, view, archived) : []),
                    ...(await incomeRows(userId, id, view, archived)),
                ];
            } catch {
                return null;
            }
        },
        { invalidMessage: 'Invalid income update' },
    );
}
