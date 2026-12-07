'use client';

import { Button } from '@/components/ecds-v1/compat';

/**
 * Shown when a page fails on the server or while rendering. The digest is the
 * code logged with the error (src/instrumentation.ts), so it can be traced.
 */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    return (
        <div className="finance-page" role="alert">
            <h1>Algo deu errado</h1>
            <p>Não foi possível carregar esta página. Tente de novo em instantes.</p>
            {error.digest && <p>Código do erro: {error.digest}</p>}
            <div>
                <Button type="button" onClick={reset}>
                    Tentar de novo
                </Button>
            </div>
        </div>
    );
}
