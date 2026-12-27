import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { getCategoryBudgetReport, setCategoryBudget } from '@/modules/budgets/service';
import { currentMonth } from '@/lib/local-date';
import { PERIOD } from '@/lib/period';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const period = new URL(request.url).searchParams.get('period') ?? currentMonth();
        const report = await getCategoryBudgetReport(prisma, userId, period);

        return Response.json(
            {
                period: report.period,
                categories: report.categories.map((row) => ({
                    ...row,
                    spentInCents: row.spentInCents.toString(),
                    limitInCents: row.limitInCents?.toString() ?? null,
                    remainingInCents: row.remainingInCents?.toString() ?? null,
                })),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error);
    }
}

export async function PUT(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const budget = await setCategoryBudget(prisma, userId, await request.json());

        return Response.json(
            {
                budget: {
                    ...budget,
                    limitInCents: budget.limitInCents.toString(),
                    rolloverInCents: budget.rolloverInCents.toString(),
                    rolloverCapInCents: budget.rolloverCapInCents?.toString() ?? null,
                },
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid budget request' });
    }
}

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const { period, limits } = z
            .object({
                period: z.string().regex(PERIOD),
                limits: z
                    .array(
                        z.object({
                            categoryId: z.string().trim().min(1),
                            limitInCents: z.string().regex(/^[1-9]\d{0,17}$/),
                        }),
                    )
                    .min(1)
                    .max(1000),
            })
            .parse(await request.json());
        if (new Set(limits.map((l) => l.categoryId)).size !== limits.length)
            return Response.json({ error: 'Duplicate categories' }, { status: 400 });
        await prisma.$transaction(async (tx) => {
            for (const limit of limits) await setCategoryBudget(tx, userId, { period, ...limit });
        });
        return Response.json({ saved: limits.length });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid budget request' });
    }
}
