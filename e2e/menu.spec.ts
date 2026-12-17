import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the menu ends with settings and sign-out side by side', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Menu', onboardedAt: new Date() } });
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
        await page.goto('/incomes');
        const menu = page.locator('.header__menu');
        const settings = menu.getByTitle('Configurações');
        const signOut = menu.getByTitle('Sair');
        const boxes = [(await settings.boundingBox())!, (await signOut.boundingBox())!, (await menu.boundingBox())!];
        expect(Math.abs(boxes[0].y - boxes[1].y)).toBeLessThan(1);
        expect(boxes[1].x).toBeGreaterThanOrEqual(boxes[0].x + boxes[0].width);
        expect(boxes[1].x + boxes[1].width).toBeLessThanOrEqual(boxes[2].x + boxes[2].width);

        await settings.click();
        await expect(page).toHaveURL(/\/settings$/);
        await expect(settings).toHaveAttribute('aria-current', 'page');
        await signOut.click();
        await expect(page).toHaveURL(/\/sign-in/);
        expect(await db.session.count({ where: { userId } })).toBe(0);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
