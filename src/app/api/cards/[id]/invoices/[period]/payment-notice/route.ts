import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { withSerializableRetry } from '@/lib/serializable';
import { dismissPaymentNotice, settlePaymentNotice } from '@/modules/cards/payment-notices';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; period: string }> };

/** Records the payments of the notice; `{ registerTotal: true }` also creates the expense with the invoice's total. */
export async function POST(request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        const input: unknown = await request.json();
        await withSerializableRetry(() =>
            prisma.$transaction((transaction) => settlePaymentNotice(transaction, userId, id, period, input), {
                isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            }),
        );
        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid payment notice' });
    }
}

export async function DELETE(_request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        await dismissPaymentNotice(prisma, userId, id, period);
        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error);
    }
}
