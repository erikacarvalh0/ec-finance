import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { setImportedExpenseFixed } from '@/modules/expenses/fixed';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

async function setFixed({ params }: Context, fixed: boolean) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        await setImportedExpenseFixed(prisma, userId, id, fixed);

        return Response.json({ isFixed: fixed });
    } catch (error) {
        return toErrorResponse(error);
    }
}

/** Marks an imported purchase as a fixed expense. */
export function POST(_request: Request, context: Context) {
    return setFixed(context, true);
}

/** Takes the mark off: the purchase is a variable expense again. */
export function DELETE(_request: Request, context: Context) {
    return setFixed(context, false);
}
