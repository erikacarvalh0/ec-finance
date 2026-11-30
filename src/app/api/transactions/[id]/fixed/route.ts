import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { markCardTransactionFixed } from '@/modules/finance/fixed-expenses-service';

export const runtime = 'nodejs';

export async function POST(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        await markCardTransactionFixed(prisma, userId, id);

        return Response.json({ isFixed: true });
    } catch (error) {
        return toErrorResponse(error);
    }
}
