/**
 * Result of a Server Action that mutates data. Safe to import on the client.
 * `data` carries what the action hands back (e.g. the rows of a new record).
 */
export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

/** Throws the action's error so form helpers (useSubmitAction) can show it; returns its data otherwise. */
export function unwrapActionResult<T>(result: ActionResult<T>, fallback: string): T {
    if (!result.ok) {
        throw new Error(result.error || fallback);
    }
    return result.data;
}
