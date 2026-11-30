import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { addInvestmentSnapshot } from '@/modules/finance/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const snapshot = await addInvestmentSnapshot(
            prisma,
            userId,
            id,
            await request.json(),
        );

        return Response.json({
            snapshot: {
                ...snapshot,
                amountInCents: snapshot.amountInCents.toString(),
            },
        }, { status: 201 });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid valuation' });
    }
}
