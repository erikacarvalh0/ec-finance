import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { requirePageUser } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { getOnboarding } from '@/modules/onboarding/progress';

/**
 * Shared shell for the signed-in pages. Living in a layout (instead of each
 * page) lets the header render before page data resolves and keeps it
 * mounted across client navigations; `loading.tsx` fills <main> meanwhile.
 *
 * The session is checked here, before the shell renders: checked only in the
 * page (inside loading.tsx's Suspense boundary), a signed-out visitor saw the
 * menu for a moment before the client-side redirect to /sign-in.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
    const user = await requirePageUser();
    return <AppShell onboarding={await getOnboarding(prisma, user.id)}>{children}</AppShell>;
}
