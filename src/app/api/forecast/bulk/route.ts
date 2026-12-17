import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { updateForecastOccurrences } from '@/modules/forecast/occurrences';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const kindSchema = z.object({ kind: z.enum(['expense', 'income']) });

/** Marks several months paid/received (or pending) at once: `{ kind, status, items: [{ sourceId, month }] }`. */
export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const body: unknown = await request.json();
        const { kind } = kindSchema.parse(body);
        // items and status are checked by updateForecastOccurrences.
        const count = await updateForecastOccurrences(
            prisma,
            userId,
            kind,
            body as Parameters<typeof updateForecastOccurrences>[3],
        );
        return Response.json({ count });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid selection' });
    }
}
