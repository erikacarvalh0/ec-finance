import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { getUserCardInvoice } from '@/modules/cards/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; period: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        const invoice = await getUserCardInvoice(prisma, userId, id, period);

        return Response.json(
            {
                ...invoice,
                totalInCents: invoice.totalInCents.toString(),
                lines: invoice.lines.map((line) => ({
                    ...line,
                    amountInCents: line.amountInCents.toString(),
                })),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error);
    }
}
