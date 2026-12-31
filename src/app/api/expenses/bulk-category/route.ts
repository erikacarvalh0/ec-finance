import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { bulkReclassifyExpenses, expenseCategorySchema } from '@/modules/expenses/bulk-category';

/** Moves expenses of the table to one category (or none): `{ items: [{ id, from }], categoryId }`. */
export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const input = expenseCategorySchema.parse(await request.json());
        const count = await bulkReclassifyExpenses(prisma, userId, input);
        return Response.json({ count });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid selection' });
    }
}
