import Link from 'next/link';
import { connection } from 'next/server';

/**
 * Rendered per request, not prerendered: the enforced CSP (src/proxy.ts) needs
 * a fresh nonce on the page's scripts, and a static 404 would have none.
 */
export default async function NotFound() {
    await connection();
    return (
        <main className="finance-page">
            <h1>Página não encontrada</h1>
            <p>O endereço pode ter mudado ou o registro não existe mais.</p>
            <Link href="/">Voltar para a visão geral</Link>
        </main>
    );
}
