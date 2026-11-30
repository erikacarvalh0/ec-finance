import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { updateOwnedExpense } from '@/modules/finance/edit-record';

export const runtime = 'nodejs';

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const result = await updateOwnedExpense(
            prisma,
            userId,
            id,
            await request.json(),
        );

        return Response.json({
            expense: {
                ...result,
                amountInCents: result.amountInCents.toString(),
            },
        }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid expense update' });
    }
}
