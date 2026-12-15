import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { bulkReclassifyIncomes } from '@/modules/income/bulk-category';

const schema = z
    .object({
        ids: z.array(z.string().trim().min(1)).min(1).max(100),
        categoryId: z.string().trim().min(1).nullable(),
    })
    .strict()
    .refine((input) => new Set(input.ids).size === input.ids.length);

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const input = schema.parse(await request.json());
        const count = await bulkReclassifyIncomes(prisma, userId, input.ids, input.categoryId);
        return Response.json({ count });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid selection' });
    }
}
