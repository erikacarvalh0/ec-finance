import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { getCategoryBudgetReport, setCategoryBudget } from '@/modules/budgets/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const period = new URL(request.url).searchParams.get('period')
            ?? new Date().toISOString().slice(0, 7);
        const report = await getCategoryBudgetReport(prisma, userId, period);

        return Response.json({
            period: report.period,
            categories: report.categories.map((row) => ({
                ...row,
                spentInCents: row.spentInCents.toString(),
                limitInCents: row.limitInCents?.toString() ?? null,
                remainingInCents: row.remainingInCents?.toString() ?? null,
            })),
        }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error);
    }
}

export async function PUT(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const budget = await setCategoryBudget(prisma, userId, await request.json());

        return Response.json({
            budget: {
                ...budget,
                limitInCents: budget.limitInCents.toString(),
                rolloverInCents: budget.rolloverInCents.toString(),
                rolloverCapInCents: budget.rolloverCapInCents?.toString() ?? null,
            },
        }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid budget request' });
    }
}
