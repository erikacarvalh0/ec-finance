import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { correctInvestmentSnapshot, deleteInvestmentSnapshot } from '@/modules/investments/snapshot-corrections';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string; snapshotId: string }> };

export async function PATCH(request: Request, { params }: Params) {
    try {
        const userId = await requireCurrentUserId();
        const { id, snapshotId } = await params;

        const snapshot = await correctInvestmentSnapshot(prisma, userId, id, snapshotId, await request.json());

        return Response.json(
            {
                snapshot: {
                    id: snapshot.id,
                    amountInCents: snapshot.amountInCents.toString(),
                    recordedAt: snapshot.recordedAt.toISOString().slice(0, 10),
                },
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid valuation', notFoundMessage: 'Snapshot not found' });
    }
}

export async function DELETE(_request: Request, { params }: Params) {
    try {
        const userId = await requireCurrentUserId();
        const { id, snapshotId } = await params;
        await deleteInvestmentSnapshot(prisma, userId, id, snapshotId);

        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid valuation', notFoundMessage: 'Snapshot not found' });
    }
}
