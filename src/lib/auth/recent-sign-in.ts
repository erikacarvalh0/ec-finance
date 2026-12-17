import { auth } from '@/lib/auth';

const RECENT_MS = 10 * 60_000;

/**
 * Whether the current session started in the last 10 minutes. Asked before what
 * cannot be undone, so that a stolen or forgotten session is not enough.
 */
export async function signedInRecently(now = Date.now()) {
    const signedInAt = (await auth())?.signedInAt;
    return Boolean(signedInAt) && now - Date.parse(signedInAt!) < RECENT_MS;
}
