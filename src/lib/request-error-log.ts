import type { Instrumentation } from 'next';

type ErrorContext = Parameters<Instrumentation.onRequestError>[2];

const MAX_MESSAGE = 300;

/**
 * One JSON line per unhandled server error, for the Vercel runtime logs.
 * `digest` is the code Next shows on the error screen, so a user can report it
 * and the matching line can be found. Only the route pattern is logged (no
 * ids, query string, headers or cookies), and the message is truncated.
 */
export function requestErrorLogLine(error: unknown, method: string, context: ErrorContext) {
    const failure = error instanceof Error ? error : new Error(String(error));
    const digest = (error as { digest?: unknown } | null)?.digest;
    return JSON.stringify({
        level: 'error',
        event: 'request_error',
        digest: typeof digest === 'string' ? digest : null,
        method,
        route: context.routePath,
        routeType: context.routeType,
        renderSource: context.renderSource ?? null,
        name: failure.name,
        message: failure.message.slice(0, MAX_MESSAGE),
    });
}
