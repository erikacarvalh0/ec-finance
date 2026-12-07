import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { createInvestment, listInvestments } from '@/modules/finance/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const userId = await requireCurrentUserId();
        const investments = await listInvestments(prisma, userId);

        return Response.json(
            {
                investments: investments.map((investment) => ({
                    ...investment,
                    snapshots: investment.snapshots.map((snapshot) => ({
                        ...snapshot,
                        amountInCents: snapshot.amountInCents.toString(),
                    })),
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
        const investment = await createInvestment(prisma, userId, await request.json());

        return Response.json({ investment }, { status: 201 });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid investment' });
    }
}
