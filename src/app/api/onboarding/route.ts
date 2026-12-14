import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { recordOnboardingVisit } from '@/modules/onboarding/progress';

export const runtime = 'nodejs';

const visitSchema = z.object({ pathname: z.string().startsWith('/').max(512) });

/** Records the page the user opened; answers with the checklist, or null once it is done. */
export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const { pathname } = visitSchema.parse(await request.json());

        return Response.json({ steps: await recordOnboardingVisit(prisma, userId, pathname) });
    } catch (error) {
        return toErrorResponse(error);
    }
}
