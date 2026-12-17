import { canJoinBeta } from '@/lib/auth/beta-access';
import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { prisma } from '@/lib/prisma';
import { authAdapter } from '@/lib/auth/adapter';
import { logAuthFailure } from '@/lib/auth/monitoring';

const DAY_IN_SECONDS = 24 * 60 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
    adapter: authAdapter(prisma),
    providers: [Google],
    logger: {
        error: logAuthFailure,
    },
    session: {
        strategy: 'database',
        // Ends after 7 days without use; each day of use renews it.
        maxAge: 7 * DAY_IN_SECONDS,
        updateAge: DAY_IN_SECONDS,
    },
    pages: {
        signIn: '/sign-in',
    },
    callbacks: {
        signIn({ account, profile }) {
            if (process.env.BETA_ALLOWED_EMAILS === undefined) return true;
            return (
                account?.provider === 'google' &&
                canJoinBeta(process.env.BETA_ALLOWED_EMAILS, profile?.email, profile?.email_verified)
            );
        },
        session({ session, user }) {
            // Built field by field: this is also the body of /api/auth/session, and with database
            // sessions `session` is the whole row, including fields the browser must not read.
            const { createdAt } = session as { createdAt?: Date | null };
            return {
                signedInAt: createdAt?.toISOString() ?? null,
                user: { id: user.id, name: user.name, email: user.email, image: user.image },
                expires: session.expires,
            };
        },
    },
});
