import { afterAll } from 'vitest';

/**
 * The ECDS Input re-validates 1 s after each keystroke (setTimeout in the
 * compiled package). A test file that ends sooner tears jsdom down first, and
 * the late setState fails with "window is not defined", an unhandled error
 * that fails the whole run. Timers still pending when a file ends belong to
 * components already unmounted, so they are cleared instead of left to fire.
 */
const pending = new Set<ReturnType<typeof setTimeout>>();
const schedule = globalThis.setTimeout;
const cancel = globalThis.clearTimeout;

globalThis.setTimeout = ((handler: (...args: unknown[]) => void, timeout?: number, ...args: unknown[]) => {
    const id = schedule(
        (...callArgs: unknown[]) => {
            pending.delete(id);
            handler(...callArgs);
        },
        timeout,
        ...args,
    );
    pending.add(id);
    return id;
}) as typeof setTimeout;

globalThis.clearTimeout = ((id?: ReturnType<typeof setTimeout>) => {
    if (id !== undefined) pending.delete(id);
    cancel(id);
}) as typeof clearTimeout;

afterAll(() => {
    pending.forEach((id) => cancel(id));
    pending.clear();
});
