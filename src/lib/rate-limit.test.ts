import { afterEach, describe, expect, it, vi } from 'vitest';
import { enforceRateLimit, RATE_LIMITS } from './rate-limit';

const db = (queryRaw: () => Promise<unknown>) => ({ $queryRaw: vi.fn(queryRaw) }) as never;

afterEach(() => vi.restoreAllMocks());

describe('enforceRateLimit', () => {
    const now = new Date('2026-12-19T12:00:45.000Z');

    it('accepts requests up to the limit', async () => {
        await expect(
            enforceRateLimit(
                db(async () => [{ count: RATE_LIMITS.api }]),
                'user-a',
                'api',
                now,
            ),
        ).resolves.toBeUndefined();
    });

    it('rejects above it, saying when to retry', async () => {
        await expect(
            enforceRateLimit(
                db(async () => [{ count: RATE_LIMITS.api + 1 }]),
                'user-a',
                'api',
                now,
            ),
        ).rejects.toMatchObject({ name: 'RateLimitError', retryAfterInSeconds: 15 });
    });

    it('lets the request through when counting fails', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        await expect(
            enforceRateLimit(
                db(async () => {
                    throw new Error('table missing');
                }),
                'user-a',
                'api',
                now,
            ),
        ).resolves.toBeUndefined();
        expect(JSON.parse(log.mock.calls[0][0])).toEqual({
            level: 'error',
            event: 'rate_limit.failure',
            bucket: 'api',
        });
    });
});
