import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { updateForecastOccurrence } from '@/modules/forecast/occurrences';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const pathSchema = z.object({
    kind: z.enum(['expense', 'income']),
    id: z.string().min(1),
});

export async function PATCH(
    request: Request,
    {
        params,
    }: {
        params: Promise<{ kind: string; id: string }>;
    },
) {
    try {
        const userId = await requireCurrentUserId();
        const path = pathSchema.safeParse(await params);

        if (!path.success) {
            return Response.json({ error: 'Invalid occurrence' }, { status: 400 });
        }

        const updated = await updateForecastOccurrence(
            prisma,
            userId,
            path.data.kind,
            path.data.id,
            await request.json(),
        );

        return Response.json(
            {
                occurrence: {
                    id: updated.id,
                    status: updated.status,
                    actualAmountInCents: updated.actualAmountInCents?.toString() ?? null,
                },
            },
            {
                headers: {
                    'Cache-Control': 'no-store',
                },
            },
        );
    } catch (error) {
        return toErrorResponse(error, {
            invalidMessage: 'Invalid occurrence update',
            notFoundMessage: 'Occurrence not found',
        });
    }
}
