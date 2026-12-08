import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { deleteInvoicePayment } from '@/modules/cards/payment-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; period: string; paymentId: string }> };

export async function DELETE(_request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period, paymentId } = await params;
        await deleteInvoicePayment(prisma, userId, id, period, paymentId);

        return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid invoice payment' });
    }
}
