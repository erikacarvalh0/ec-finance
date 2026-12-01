import type { ActionResult } from '@/lib/action-result';
import { toErrorResponse, type ErrorResponseOptions } from '@/lib/error-response';

/**
 * Server-only. Runs the body of a Server Action and maps known domain errors to
 * `{ ok: false, error }` with the same messages the API routes return.
 * Unknown errors are rethrown (as in `toErrorResponse`).
 */
export async function runAction<T = void>(
    task: () => Promise<T>,
    options: ErrorResponseOptions = {},
): Promise<ActionResult<T>> {
    try {
        return { ok: true, data: await task() };
    } catch (error) {
        const response = toErrorResponse(error, options);
        const body: { error?: unknown } = await response.json();
        return { ok: false, error: typeof body.error === 'string' ? body.error : 'Erro inesperado.' };
    }
}
