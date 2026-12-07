type SendJsonOptions = {
    method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    /** Serialized as JSON. Omit it to send a request without a body. */
    body?: unknown;
    /** User-facing message thrown when the request fails. */
    errorMessage: string;
    /**
     * When true (default), the API's `{ error }` message replaces
     * `errorMessage`. Set it to false where the API message is not meant
     * for the user.
     */
    preferApiError?: boolean;
};

/**
 * Sends a same-origin JSON request to the app's API and throws an Error with
 * a user-facing message when the response is not ok.
 */
export async function sendJson(
    url: string,
    { method = 'POST', body, errorMessage, preferApiError = true }: SendJsonOptions,
): Promise<Response> {
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        ...(body === undefined
            ? {}
            : {
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(body),
              }),
    });

    if (!response.ok) {
        const data = preferApiError ? await response.json().catch(() => ({})) : {};

        throw new Error(typeof data.error === 'string' ? data.error : errorMessage);
    }

    return response;
}
