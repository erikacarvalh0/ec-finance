import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { importCardTransactions } from '@/modules/transactions/import';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const body: unknown = await request.json();
        if (
            !body ||
            typeof body !== 'object' ||
            Array.isArray(body) ||
            !('cardId' in body) ||
            typeof body.cardId !== 'string' ||
            !('transactions' in body) ||
            ('period' in body && typeof body.period !== 'string')
        ) {
            return Response.json({ error: 'Invalid transaction import' }, { status: 400 });
        }

        const result = await importCardTransactions(
            prisma,
            userId,
            body.cardId,
            body.transactions,
            'period' in body ? (body.period as string) : undefined,
        );
        return Response.json(result, {
            status: 200,
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid transaction import' });
    }
}
