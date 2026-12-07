import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('a single click on a sidebar item navigates, with the hover line under the label', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Menu' } });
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
        await page.goto('/');
        const reports = page.locator('.header__menu-link', { hasText: 'Relatórios' });
        // Wait for hydration instead of retrying the click: a retry would hide a lost first click (#171).
        await expect
            .poll(() => reports.evaluate((el) => Object.keys(el).some((key) => key.startsWith('__reactProps'))))
            .toBe(true);

        await reports.hover();
        const line = await reports.evaluate((el) => {
            const after = getComputedStyle(el, '::after');
            return { bottom: after.bottom, left: parseFloat(after.left) };
        });
        expect(line.bottom).toBe('-4px');
        expect(line.left).toBeGreaterThan(0);

        await reports.click();
        await expect(page).toHaveURL(/\/reports$/, { timeout: 10000 });
        await expect(page.getByRole('heading', { level: 1, name: 'Relatórios' })).toBeVisible();
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
