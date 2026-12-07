import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';

export class UnauthorizedError extends Error {
    constructor() {
        super('Authentication required');
        this.name = 'UnauthorizedError';
    }
}

export async function requireCurrentUserId(): Promise<string> {
    const session = await auth();
    const userId = session?.user?.id;

    if (typeof userId !== 'string' || !userId.trim()) {
        throw new UnauthorizedError();
    }

    return userId;
}

export type PageUser = { id: string; name?: string | null; email?: string | null };

/**
 * For server pages: the signed-in user, or a redirect to /sign-in.
 * API routes and Server Actions use requireCurrentUserId (401) instead.
 */
export async function requirePageUser(): Promise<PageUser> {
    const session = await auth();
    const id = session?.user?.id;

    if (typeof id !== 'string' || !id.trim()) {
        redirect('/sign-in');
    }

    return { id, name: session?.user?.name, email: session?.user?.email };
}
