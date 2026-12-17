import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { matchImportedPayments } from '@/modules/cards/imported-payments';
import { keepImportedPayments } from '@/modules/cards/payment-notices';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; period: string }> };

/**
 * Says what the payments read from the invoice of `period` mean for the
 * previous one. Nothing is saved: the dialog records them, once confirmed,
 * through the previous invoice's `payments` endpoint.
 */
export async function POST(request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        const match = await matchImportedPayments(prisma, userId, id, period, await request.json());
        return Response.json(
            {
                ...match,
                balanceInCents: match.balanceInCents.toString(),
                payments: match.payments.map((payment) => ({
                    ...payment,
                    amountInCents: payment.amountInCents.toString(),
                })),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid imported payments' });
    }
}

/** Keeps payments whose invoice has no purchases yet: that month's pages show them (see payment-notices.ts). */
export async function PUT(request: Request, { params }: Context) {
    try {
        const userId = await requireCurrentUserId();
        const { id, period } = await params;
        await keepImportedPayments(prisma, userId, id, period, await request.json());
        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid imported payments' });
    }
}
