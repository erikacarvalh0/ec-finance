import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the new card dialog is as wide as the new expense one', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Card dialog', onboardedAt: new Date() } });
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
        const width = (name: string) =>
            page.getByRole('dialog', { name }).evaluate((dialog) => (dialog as HTMLElement).offsetWidth);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/cards');
        await page.getByRole('button', { name: 'Novo cartão' }).first().click();
        expect(await width('Novo cartão')).toBe(660);
        await page.goto('/expenses');
        await page.getByRole('button', { name: 'Nova despesa' }).first().click();
        expect(await width('Nova despesa')).toBe(660);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
