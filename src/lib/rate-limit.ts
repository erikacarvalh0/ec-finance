import type { PrismaClient } from '@prisma/client';
import { RateLimitError } from '@/lib/errors';

const WINDOW_MS = 60_000;

/** Requests per minute and user. `api` covers every API route and Server Action. */
export const RATE_LIMITS = { api: 300, 'import-file': 20 } as const;

/**
 * Counts one request and throws RateLimitError above the limit. The count is in
 * the database because each serverless instance has its own memory. If counting
 * fails the request goes on: the limit must not take the app down.
 */
export async function enforceRateLimit(
    db: Pick<PrismaClient, '$queryRaw'>,
    userId: string,
    bucket: keyof typeof RATE_LIMITS,
    now = new Date(),
) {
    const windowStart = new Date(Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS);
    let count = 0;
    try {
        const rows = await db.$queryRaw<{ count: number }[]>`
            INSERT INTO "RequestCount" ("userId", "bucket", "windowStart", "count")
            VALUES (${userId}, ${bucket}, ${windowStart.toISOString()}::timestamp, 1)
            ON CONFLICT ("userId", "bucket") DO UPDATE SET
                "count" = CASE
                    WHEN "RequestCount"."windowStart" = EXCLUDED."windowStart" THEN "RequestCount"."count" + 1
                    ELSE 1
                END,
                "windowStart" = EXCLUDED."windowStart"
            RETURNING "count"`;
        count = rows[0].count;
    } catch {
        console.error(JSON.stringify({ level: 'error', event: 'rate_limit.failure', bucket }));
    }
    if (count > RATE_LIMITS[bucket]) {
        throw new RateLimitError(Math.ceil((windowStart.getTime() + WINDOW_MS - now.getTime()) / 1000));
    }
}
