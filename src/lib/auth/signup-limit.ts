import { createHmac } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { utcDate } from '@/lib/period';

/**
 * New accounts a day from one network address. It is per day, not forever:
 * mobile carriers and offices put many people behind the same address.
 */
export const MAX_SIGNUPS_PER_DAY = 20;

/** The first 64 bits of an IPv6 address: one connection owns all the addresses under them. */
function ipv6Network(address: string) {
    const [head, tail] = address.split('%')[0].split('::');
    const groups = head ? head.split(':') : [];
    const last = tail ? tail.split(':') : [];
    const full =
        tail === undefined
            ? groups
            : [...groups, ...Array<string>(Math.max(0, 8 - groups.length - last.length)).fill('0'), ...last];
    return full
        .slice(0, 4)
        .map((group) => parseInt(group, 16).toString(16))
        .join(':');
}

/** The visitor's address, from the headers Vercel sets itself (a client cannot forge them there). */
export function clientNetwork(headers: Headers) {
    const address = (headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0])?.trim();
    if (!address) return null;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return mapped[1];
    return address.includes(':') ? ipv6Network(address.toLowerCase()) : address;
}

/**
 * Counts one more account from this network today; false above the limit. Only a
 * keyed hash of the address is stored, and earlier days are deleted. If counting
 * fails the sign-up goes on: the limit must not close the app.
 */
export async function allowSignup(
    db: Pick<PrismaClient, '$queryRaw' | 'signupCount'>,
    network: string | null,
    secret: string,
    now = new Date(),
) {
    if (!network) return true;
    const addressHash = createHmac('sha256', secret).update(`signup:${network}`).digest('hex');
    const day = now.toISOString().slice(0, 10);
    try {
        await db.signupCount.deleteMany({ where: { day: { lt: utcDate(day) } } });
        const rows = await db.$queryRaw<{ count: number }[]>`
            INSERT INTO "SignupCount" ("addressHash", "day", "count")
            VALUES (${addressHash}, ${day}::date, 1)
            ON CONFLICT ("addressHash", "day") DO UPDATE SET "count" = "SignupCount"."count" + 1
            RETURNING "count"`;
        return rows[0].count <= MAX_SIGNUPS_PER_DAY;
    } catch {
        console.error(JSON.stringify({ level: 'error', event: 'signup_limit.failure' }));
        return true;
    }
}
