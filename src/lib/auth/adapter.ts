import { PrismaAdapter } from '@auth/prisma-adapter';
import type { PrismaClient } from '@prisma/client';
import type { Adapter } from 'next-auth/adapters';

/**
 * The Prisma adapter, without storing the provider's tokens: Google is only used
 * to sign in, and what is not in the database cannot leak from it.
 */
export function authAdapter(prisma: PrismaClient): Adapter {
    return {
        ...PrismaAdapter(prisma),
        async linkAccount({ userId, type, provider, providerAccountId }) {
            await prisma.account.create({ data: { userId, type, provider, providerAccountId } });
        },
    };
}
