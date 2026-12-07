import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { previewOwnedProviderCardBatch } from '@/modules/open-finance/owned-card-preview';
import type { ProviderCardBatch } from '@/modules/open-finance/adapter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const body: unknown = await request.json();
        if (
            !body ||
            typeof body !== 'object' ||
            Array.isArray(body) ||
            !('connectionId' in body) ||
            !('batch' in body) ||
            typeof body.connectionId !== 'string' ||
            !body.connectionId.trim() ||
            !body.batch ||
            typeof body.batch !== 'object' ||
            Array.isArray(body.batch)
        ) {
            return Response.json({ error: 'Invalid provider preview' }, { status: 400 });
        }

        const result = await previewOwnedProviderCardBatch(
            prisma,
            userId,
            body.connectionId,
            body.batch as ProviderCardBatch,
        );
        return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid provider preview' });
    }
}
