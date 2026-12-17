import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { endAllSessions } from '@/modules/settings/account';

export const runtime = 'nodejs';

/** Signs the user out on every device, this one included. */
export async function DELETE() {
    try {
        await endAllSessions(prisma, await requireCurrentUserId());

        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error);
    }
}
