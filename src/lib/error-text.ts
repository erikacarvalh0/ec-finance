export const APP_UPDATED_MESSAGE =
    'O app foi atualizado e nada foi salvo. Copie o que digitou, recarregue a página e tente de novo.';

/**
 * A failed mutation's message for the user. A tab opened before a deploy calls
 * Server Actions by ids the new build no longer has: Next.js then throws an
 * UnrecognizedActionError with a technical message, and the action never runs.
 * The page is not reloaded here, so what was typed is not lost. Matched by name
 * because Next.js only exports its own check as `unstable_`.
 */
export function errorText(error: unknown, fallback: string): string {
    if (!(error instanceof Error)) return fallback;
    if (error.name === 'UnrecognizedActionError') return APP_UPDATED_MESSAGE;
    return error.message || fallback;
}
