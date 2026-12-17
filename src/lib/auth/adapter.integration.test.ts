import { PrismaClient } from '@prisma/client';
import { afterAll, expect, it } from 'vitest';
import { authAdapter } from './adapter';

const prisma = new PrismaClient();
let userId: string;

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
});

it('links the Google account without its tokens, and still finds the user by it', async () => {
    const adapter = authAdapter(prisma);
    userId = (await prisma.user.create({ data: { email: `adapter-${Date.now()}@example.test` } })).id;
    await adapter.linkAccount!({
        userId,
        type: 'oidc',
        provider: 'google',
        providerAccountId: userId,
        access_token: 'secret',
        refresh_token: 'secret',
        id_token: 'secret',
        scope: 'openid',
    });

    expect(await prisma.account.findFirst({ where: { userId } })).toMatchObject({
        provider: 'google',
        providerAccountId: userId,
        access_token: null,
        refresh_token: null,
        id_token: null,
    });
    expect((await adapter.getUserByAccount!({ provider: 'google', providerAccountId: userId }))?.id).toBe(userId);
});
