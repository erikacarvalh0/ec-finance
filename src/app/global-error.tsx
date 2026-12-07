'use client';

/** Last resort when the root layout itself fails; replaces the whole document. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    return (
        <html lang="pt-BR">
            <body>
                <main role="alert" style={{ fontFamily: 'sans-serif', padding: 24 }}>
                    <h1>Algo deu errado</h1>
                    <p>Não foi possível carregar o EC Finance. Tente de novo em instantes.</p>
                    {error.digest && <p>Código do erro: {error.digest}</p>}
                    <button type="button" onClick={reset}>
                        Tentar de novo
                    </button>
                </main>
            </body>
        </html>
    );
}
