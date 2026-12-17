import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { getInvoicePaymentSummary, recordInvoicePayment } from '@/modules/cards/payment-service';
import { withSerializableRetry } from '@/lib/serializable';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; period: string }> };

function serializePayment(payment: { id: string; amountInCents: bigint; paidAt: Date }) {
    return {
        id: payment.id,
        amountInCents: payment.amountInCents.toString(),
        paidAt: payment.paidAt.toISOString().slice(0, 10),
    };
}

function handleError(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2002' || error.code === 'P2034')) {
        return Response.json({ error: 'Payment update conflict; retry the request' }, { status: 409 });
    }

    return toErrorResponse(error, { invalidMessage: 'Invalid invoice payment data' });
}

export async function GET(_request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        const record = await getInvoicePaymentSummary(prisma, userId, id, period);

        return Response.json(
            {
                summary: {
                    ...record.summary,
                    totalInCents: record.summary.totalInCents.toString(),
                    paidInCents: record.summary.paidInCents.toString(),
                    balanceInCents: record.summary.balanceInCents.toString(),
                    overpaidInCents: record.summary.overpaidInCents.toString(),
                },
                payments: record.payments.map(serializePayment),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return handleError(error);
    }
}

export async function POST(request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        const input = await request.json();

        const payment = await withSerializableRetry(() =>
            prisma.$transaction(async (transaction) => recordInvoicePayment(transaction, userId, id, period, input), {
                isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            }),
        );

        return Response.json(
            { payment: serializePayment(payment) },
            {
                status: 201,
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch (error) {
        return handleError(error);
    }
}
