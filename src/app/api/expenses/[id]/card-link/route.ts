import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { linkManualCardExpense } from '@/modules/cards/service';

export const runtime = 'nodejs';

const inputSchema = z.object({
    transactionId: z.string().trim().min(1),
});

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const { transactionId } = inputSchema.parse(await request.json());

        await linkManualCardExpense(prisma, userId, id, transactionId);

        return Response.json({ linked: true });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return Response.json({ error: 'Transaction already linked' }, { status: 409 });
        }

        return toErrorResponse(error, { invalidMessage: 'Invalid card link' });
    }
}
