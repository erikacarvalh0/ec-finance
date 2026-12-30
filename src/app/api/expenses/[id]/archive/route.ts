import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { setExpenseArchived } from '@/modules/expenses/archive';
import { fromMonthSchema } from '@/modules/expenses/split';

export const runtime = 'nodejs';

const inputSchema = z.object({ archived: z.boolean(), from: fromMonthSchema.optional() }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const { archived, from } = inputSchema.parse(await request.json());
        const updated = await setExpenseArchived(prisma, userId, id, archived, from);

        if (!updated) {
            return Response.json({ error: 'Record not found or already in requested state' }, { status: 404 });
        }

        return Response.json({ archived }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid archive request' });
    }
}
