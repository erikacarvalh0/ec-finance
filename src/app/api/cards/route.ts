import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { createManualCard, listUserCards } from '@/modules/cards/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const userId = await requireCurrentUserId();

        return Response.json(
            {
                cards: await listUserCards(prisma, userId),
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
        const card = await createManualCard(prisma, userId, await request.json());

        return Response.json(
            { card: { ...card, creditLimitInCents: card.creditLimitInCents?.toString() ?? null } },
            { status: 201 },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid card details' });
    }
}
