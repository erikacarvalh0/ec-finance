import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { endOwnedRecurrence } from '@/modules/finance/end-recurrence';

export const runtime = 'nodejs';

const endSchema = z.object({
    endsOn: z.iso.date(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { kind, id } = await params;

        if (kind !== 'expense' && kind !== 'income') {
            return Response.json({ error: 'Invalid source type' }, { status: 400 });
        }

        const data = endSchema.parse(await request.json());
        await endOwnedRecurrence(prisma, userId, kind, id, data.endsOn);

        return Response.json(
            { endsOn: data.endsOn },
            {
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid recurrence end date' });
    }
}
