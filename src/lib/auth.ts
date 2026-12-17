import { headers } from 'next/headers';
import { canJoinBeta } from '@/lib/auth/beta-access';
import { allowSignup, clientNetwork } from '@/lib/auth/signup-limit';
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
        async signIn({ account, profile }) {
            if (account?.provider !== 'google') return false;
            if (!canJoinBeta(process.env.BETA_ALLOWED_EMAILS, profile?.email, profile?.email_verified)) return false;

            // Only new accounts count for the limit; who already has one always gets in.
            const { provider, providerAccountId } = account;
            const known = await prisma.account.findUnique({
                where: { provider_providerAccountId: { provider, providerAccountId } },
                select: { userId: true },
            });
            if (known) return true;
            const network = clientNetwork(await headers());
            return (await allowSignup(prisma, network, process.env.AUTH_SECRET ?? '')) || '/sign-in?error=SignupLimit';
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
