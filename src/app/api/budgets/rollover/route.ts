import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { applyBudgetRollover } from '@/modules/budgets/rollover';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const result = await applyBudgetRollover(prisma, userId, await request.json());
        return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid rollover request' });
    }
}
