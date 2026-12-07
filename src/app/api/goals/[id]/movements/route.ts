import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { listGoalMovements, recordGoalMovement } from '@/modules/goals/movements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await context.params;
        const movements = await listGoalMovements(prisma, userId, id);
        return Response.json(
            {
                movements: movements.map((movement) => ({
                    ...movement,
                    amountInCents: movement.amountInCents.toString(),
                })),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error);
    }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await context.params;
        const movement = await recordGoalMovement(prisma, userId, id, await request.json());
        return Response.json(
            {
                movement: { ...movement, amountInCents: movement.amountInCents.toString() },
            },
            { status: 201, headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid goal movement' });
    }
}
