import { cache } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { enforceRateLimit } from '@/lib/rate-limit';

/**
 * One session lookup per server render: the (app) layout and the page both
 * ask for the user. Outside a render (route handlers, actions) it is a plain call.
 */
const currentSession = cache(() => auth());

export class UnauthorizedError extends Error {
    constructor() {
        super('Authentication required');
        this.name = 'UnauthorizedError';
    }
}

/** For API routes and Server Actions: the signed-in user, counting the request against their limit. */
export async function requireCurrentUserId(): Promise<string> {
    const session = await auth();
    const userId = session?.user?.id;

    if (typeof userId !== 'string' || !userId.trim()) {
        throw new UnauthorizedError();
    }

    await enforceRateLimit(prisma, userId, 'api');

    return userId;
}

export type PageUser = { id: string; name?: string | null; email?: string | null };

/**
 * For server pages: the signed-in user, or a redirect to /sign-in.
 * API routes and Server Actions use requireCurrentUserId (401) instead.
 */
export async function requirePageUser(): Promise<PageUser> {
    const session = await currentSession();
    const id = session?.user?.id;

    if (typeof id !== 'string' || !id.trim()) {
        redirect('/sign-in');
    }

    return { id, name: session?.user?.name, email: session?.user?.email };
}
