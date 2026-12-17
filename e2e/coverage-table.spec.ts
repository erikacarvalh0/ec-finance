import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the monthly coverage table keeps each month on one line', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Coverage', onboardedAt: new Date() } });
        await db.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
        const investment = await db.investment.create({ data: { userId, name: 'CDB', type: 'Renda Fixa' } });
        await db.investmentSnapshot.create({
            data: {
                investmentId: investment.id,
                userId,
                amountInCents: BigInt(3200000),
                recordedAt: new Date(Date.now() - 100 * 86400000),
            },
        });
        await context.addCookies([
            {
                name: 'authjs.session-token',
                value: sessionToken,
                url: 'http://127.0.0.1:3100',
                httpOnly: true,
                sameSite: 'Lax',
            },
        ]);
        await page.goto('/investments');
        const table = page.getByLabel('Cobertura mensal').locator('table');
        const month = table.getByRole('row').nth(1).getByRole('cell').first();
        // A click before the page is interactive opens nothing.
        await expect(async () => {
            if (!(await month.isVisible())) await page.getByText('Consultar cobertura mensal').click();
            await expect(month).toBeVisible({ timeout: 1000 });
        }).toPass({ timeout: 10000 });
        // One 20px line inside the 52px row.
        expect((await month.boundingBox())!.height).toBeLessThan(56);
        // Nothing is cut off: the table fits its box.
        expect(await table.evaluate((element) => element.scrollWidth - element.parentElement!.clientWidth)).toBe(0);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
