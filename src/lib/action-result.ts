/** Result of a Server Action that mutates data. Safe to import on the client. */
export type ActionResult = { ok: true } | { ok: false; error: string };

/** Throws the action's error so form helpers (useSubmitAction) can show it. */
export function unwrapActionResult(result: ActionResult, fallback: string): void {
    if (!result.ok) {
        throw new Error(result.error || fallback);
    }
}
