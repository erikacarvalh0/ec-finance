import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { allowSignup, MAX_SIGNUPS_PER_DAY } from './signup-limit';

const prisma = new PrismaClient();

afterAll(async () => {
    await prisma.signupCount.deleteMany();
    await prisma.$disconnect();
});

describe('allowSignup', () => {
    it('stops one network at the daily limit, not the others, and starts over the next day', async () => {
        const today = new Date('2026-12-19T23:30:00.000Z');
        const tomorrow = new Date('2026-12-20T00:10:00.000Z');
        const results = await Promise.all(
            Array.from({ length: MAX_SIGNUPS_PER_DAY + 3 }, () => allowSignup(prisma, '203.0.113.7', 's', today)),
        );
        expect(results.filter(Boolean)).toHaveLength(MAX_SIGNUPS_PER_DAY);
        expect(await allowSignup(prisma, '203.0.113.8', 's', today)).toBe(true);

        expect(await allowSignup(prisma, '203.0.113.7', 's', tomorrow)).toBe(true);
        const rows = await prisma.signupCount.findMany();
        expect(rows).toEqual([
            {
                addressHash: expect.stringMatching(/^[0-9a-f]{64}$/),
                day: new Date('2026-12-20T00:00:00.000Z'),
                count: 1,
            },
        ]);
    });
});
