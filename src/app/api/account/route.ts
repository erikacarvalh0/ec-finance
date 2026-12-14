import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { DELETE_ACCOUNT_CONFIRMATION, deleteAccount } from '@/modules/settings/account';

export const runtime = 'nodejs';

const confirmationSchema = z.object({ confirmation: z.literal(DELETE_ACCOUNT_CONFIRMATION) });

/** Deletes the signed-in user's account and all their data. The body must carry the typed confirmation. */
export async function DELETE(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        confirmationSchema.parse(await request.json());
        await deleteAccount(prisma, userId);

        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error);
    }
}
