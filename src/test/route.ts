/**
 * Helpers for API route tests. Routes are called directly with a Request and
 * the `{ params }` context Next passes; services and auth are mocked per file.
 */

/** A JSON request. Pass `body: null` for no body; a string is sent as-is (e.g. malformed JSON). */
export function jsonRequest(
    method: string,
    body: unknown = null,
    { url = 'http://localhost/api', contentType = 'application/json' }: { url?: string; contentType?: string } = {},
) {
    return new Request(url, {
        method,
        headers: contentType ? { 'Content-Type': contentType } : undefined,
        body: body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
}

/** The second argument of a dynamic route handler. */
export function routeParams<T extends Record<string, string>>(params: T) {
    return { params: Promise.resolve(params) };
}
