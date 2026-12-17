import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const origin = 'http://127.0.0.1:3100';

test('the API refuses writes from other sites and too many requests', async ({ context }) => {
    const prisma = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();

    try {
        await prisma.user.create({ data: { id: userId } });
        await prisma.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
        await context.addCookies([
            { name: 'authjs.session-token', value: sessionToken, url: origin, httpOnly: true, sameSite: 'Lax' },
        ]);
        const createGoal = (headers: Record<string, string>) =>
            context.request.post(`${origin}/api/goals`, {
                headers,
                data: { name: 'Viagem', targetInCents: '1000', savedInCents: '0' },
            });

        expect((await createGoal({ 'Sec-Fetch-Site': 'cross-site' })).status()).toBe(403);
        expect((await createGoal({ Origin: 'https://other.example' })).status()).toBe(403);
        expect(await prisma.financialGoal.count({ where: { userId } })).toBe(0);
        expect((await createGoal({ Origin: origin, 'Sec-Fetch-Site': 'same-origin' })).status()).toBe(201);

        // As if the user had already used up this minute; tried again if the minute turns in between.
        await expect(async () => {
            const windowStart = new Date(Math.floor(Date.now() / 60000) * 60000);
            await prisma.requestCount.updateMany({
                where: { userId, bucket: 'api' },
                data: { windowStart, count: 300 },
            });
            const response = await context.request.get(`${origin}/api/goals`);
            expect(response.status()).toBe(429);
            expect(Number(response.headers()['retry-after'])).toBeGreaterThan(0);
        }).toPass({ timeout: 10000 });
    } finally {
        await prisma.user.deleteMany({ where: { id: userId } });
        await prisma.$disconnect();
    }
});
