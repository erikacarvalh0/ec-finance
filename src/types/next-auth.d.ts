import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
    interface Session {
        /** When this session started (ISO); null in sessions from before this was recorded. */
        signedInAt?: string | null;
        user: {
            id: string;
        } & DefaultSession['user'];
    }
}
