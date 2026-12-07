'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import type { InvestmentRowData } from './row-view';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { runAction } from '@/lib/run-action';
import { createInvestment } from '@/modules/finance/service';
import { summarizeInvestmentPortfolio } from '@/modules/investments/portfolio';
import { investmentRowData, loadPortfolio, matchesInvestmentFilters, type InvestmentsSearchParams } from './rows';

/**
 * Portfolio row of a just-created investment, if it matches the filters of the
 * view the user is on (`search` is the page's query string), so the form shows
 * it without waiting for the page to re-render.
 */
async function newInvestmentRows(userId: string, id: string, search: string): Promise<InvestmentRowData[]> {
    try {
        const now = new Date();
        const filters = Object.fromEntries(new URLSearchParams(search)) as InvestmentsSearchParams;
        const investments = await loadPortfolio(prisma, userId, now);
        const investment = investments.find((item) => item.id === id);
        if (!investment || !matchesInvestmentFilters(investment, filters, now)) return [];
        return [
            investmentRowData(investment, {
                totalInCents: summarizeInvestmentPortfolio(investments).totalInCents,
                now,
            }),
        ];
    } catch {
        // The investment is saved; the page re-render will still show it.
        return [];
    }
}

// Arguments come from the client: createInvestment re-validates them with zod.
export async function createInvestmentAction(input: unknown, search = ''): Promise<ActionResult<InvestmentRowData[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const investment = await createInvestment(prisma, userId, input as Parameters<typeof createInvestment>[2]);
            revalidatePath('/investments');
            return newInvestmentRows(userId, investment.id, typeof search === 'string' ? search : '');
        },
        { invalidMessage: 'Invalid investment' },
    );
}
