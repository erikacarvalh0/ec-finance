import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { auth } from '@/lib/auth';
import { AppShell } from '@/components/layout/app-shell';

export const metadata: Metadata = { title: 'Página não encontrada | Finance' };

/**
 * Rendered per request, not prerendered: the enforced CSP (src/proxy.ts) needs
 * a fresh nonce on the page's scripts, and a static 404 would have none.
 *
 * Signed in, the page keeps the app's menu so the way back is one click;
 * signed out, it points to the sign-in page instead of a page that redirects.
 */
export default async function NotFound() {
    await connection();
    const session = await auth();
    const signedIn = Boolean(session?.user?.id);
    const content = (
        <>
            <h1>Página não encontrada</h1>
            <p>O endereço pode ter mudado ou o registro não existe mais.</p>
            {signedIn ? (
                <Link href="/">Voltar para a visão geral</Link>
            ) : (
                <Link className="finance-ds-button" href="/sign-in">
                    Ir para login
                </Link>
            )}
        </>
    );
    // AppShell brings its own <main>.
    return signedIn ? (
        <AppShell>
            <div className="finance-page">{content}</div>
        </AppShell>
    ) : (
        <main className="finance-page">{content}</main>
    );
}
