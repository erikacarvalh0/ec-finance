import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the session endpoint answers with the user and the expiry only', async ({ context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Session' } });
        await db.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
        await context.addCookies([
            {
                name: 'authjs.session-token',
                value: sessionToken,
                url: 'http://127.0.0.1:3100',
                httpOnly: true,
                sameSite: 'Lax',
            },
        ]);
        const response = await context.request.get('http://127.0.0.1:3100/api/auth/session');
        expect(response.status()).toBe(200);
        const body = await response.text();
        expect(body).not.toContain(sessionToken);
        expect(JSON.parse(body)).toEqual({
            user: { id: userId, name: 'E2E Session', email: null, image: null },
            expires: expect.any(String),
            signedInAt: expect.any(String),
        });
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
