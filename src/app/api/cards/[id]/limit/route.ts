import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { configureCardLimit, getCardLimitOverview } from '@/modules/cards/limits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const estimate = await getCardLimitOverview(prisma, userId, id);
        return Response.json(
            {
                estimate: estimate && {
                    ...estimate,
                    creditLimitInCents: estimate.creditLimitInCents.toString(),
                    estimatedUsedInCents: estimate.estimatedUsedInCents.toString(),
                    estimatedAvailableInCents: estimate.estimatedAvailableInCents.toString(),
                },
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid card limit' });
    }
}

export async function PATCH(request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const card = await configureCardLimit(prisma, userId, id, await request.json());
        return Response.json(
            {
                creditLimitInCents: card.creditLimitInCents?.toString() ?? null,
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid card limit' });
    }
}
