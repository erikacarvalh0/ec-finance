import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';

/**
 * Shared shell for the signed-in pages. Living in a layout (instead of each
 * page) lets the header render before page data resolves and keeps it
 * mounted across client navigations; `loading.tsx` fills <main> meanwhile.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
    return <AppShell>{children}</AppShell>;
}
