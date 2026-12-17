import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enforceRateLimit, RATE_LIMITS } from './rate-limit';

const prisma = new PrismaClient();
let users: string[];

beforeAll(async () => {
    users = (await Promise.all([1, 2].map(() => prisma.user.create({ data: {} })))).map((user) => user.id);
});
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
});

describe('enforceRateLimit', () => {
    it('counts simultaneous requests per user and limit, and starts over the next minute', async () => {
        const now = new Date('2026-12-19T12:00:10.000Z');
        const call = (userId: string, at = now) => enforceRateLimit(prisma, userId, 'import-file', at);
        const limit = RATE_LIMITS['import-file'];

        const results = await Promise.allSettled(Array.from({ length: limit + 5 }, () => call(users[0])));
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(5);

        await expect(call(users[1])).resolves.toBeUndefined();
        await expect(enforceRateLimit(prisma, users[0], 'api', now)).resolves.toBeUndefined();
        await expect(call(users[0], new Date('2026-12-19T12:01:00.000Z'))).resolves.toBeUndefined();
        expect(
            await prisma.requestCount.findMany({
                where: { userId: users[0] },
                orderBy: { bucket: 'asc' },
                select: { bucket: true, count: true, windowStart: true },
            }),
        ).toEqual([
            { bucket: 'api', count: 1, windowStart: new Date('2026-12-19T12:00:00.000Z') },
            { bucket: 'import-file', count: 1, windowStart: new Date('2026-12-19T12:01:00.000Z') },
        ]);
    });
});
