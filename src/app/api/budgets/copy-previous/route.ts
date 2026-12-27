import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { copyPreviousMonthBudgets } from '@/modules/budgets/copy-previous';
import { PERIOD } from '@/lib/period';

export const runtime = 'nodejs';
const schema = z.object({
    targetPeriod: z.string().regex(PERIOD),
});

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const input = schema.parse(await request.json());
        const result = await copyPreviousMonthBudgets(prisma, userId, input.targetPeriod);
        return Response.json(result, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid budget period' });
    }
}
