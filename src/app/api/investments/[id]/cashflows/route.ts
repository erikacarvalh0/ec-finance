import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { recordInvestmentCashflow } from '@/modules/investments/cashflows';

export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const cashflow = await recordInvestmentCashflow(prisma, userId, id, await request.json());

        return Response.json(
            {
                cashflow: {
                    id: cashflow.id,
                    type: cashflow.type,
                    amountInCents: cashflow.amountInCents.toString(),
                    occurredAt: cashflow.occurredAt.toISOString().slice(0, 10),
                },
            },
            { status: 201, headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid investment cashflow' });
    }
}
