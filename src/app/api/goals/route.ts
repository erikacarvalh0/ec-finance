import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { createFinancialGoal, listFinancialGoals } from '@/modules/goals/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const userId = await requireCurrentUserId();
        const goals = await listFinancialGoals(prisma, userId);
        return Response.json(
            {
                goals: goals.map((goal) => ({
                    ...goal,
                    targetInCents: goal.targetInCents.toString(),
                    savedInCents: goal.savedInCents.toString(),
                })),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error);
    }
}

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const goal = await createFinancialGoal(prisma, userId, await request.json());
        return Response.json(
            {
                goal: {
                    ...goal,
                    targetInCents: goal.targetInCents.toString(),
                    savedInCents: goal.savedInCents.toString(),
                },
            },
            { status: 201, headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid financial goal' });
    }
}
