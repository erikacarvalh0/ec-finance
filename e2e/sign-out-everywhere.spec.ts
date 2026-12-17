import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';
const cookie = (value: string) => ({
    name: 'authjs.session-token',
    value,
    url: 'http://127.0.0.1:3100',
    httpOnly: true,
    sameSite: 'Lax' as const,
});

test('signing out everywhere ends the sessions of every device', async ({ browser, context, page }) => {
    const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const [here, there] = [randomUUID(), randomUUID()];
    const otherDevice = await browser.newContext();

    try {
        await prisma.user.create({ data: { id: userId, name: 'E2E Sessions' } });
        for (const sessionToken of [here, there])
            await prisma.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
        await context.addCookies([cookie(here)]);
        await otherDevice.addCookies([cookie(there)]);
        const otherPage = await otherDevice.newPage();
        await otherPage.goto('/expenses');
        await expect(otherPage).toHaveURL(/\/expenses/);

        await page.goto('/settings');
        await page.getByRole('button', { name: 'Sair de todos os aparelhos' }).click();
        await expect(page).toHaveURL(/\/sign-in/);

        await otherPage.goto('/expenses');
        await expect(otherPage).toHaveURL(/\/sign-in/);
        expect(await prisma.session.count({ where: { userId } })).toBe(0);
    } finally {
        await otherDevice.close();
        await prisma.user.deleteMany({ where: { id: userId } });
        await prisma.$disconnect();
    }
});
