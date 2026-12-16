import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

test('a form open since before a deploy asks for a reload and keeps what was typed', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'E2E Stale deploy', onboardedAt: new Date() } });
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
    try {
        await page.goto('/goals');
        // An action id from another build: the server answers that it does not exist.
        await page.route('**/goals', (route) => {
            const headers = route.request().headers();
            if (!headers['next-action']) return route.continue();
            return route.continue({
                headers: { ...headers, 'next-action': '60ceaa275f1550d3c69e47e728c3d8b045e0fa789d' },
            });
        });
        await page.getByRole('button', { name: 'Nova meta' }).first().click();
        const dialog = page.getByRole('dialog', { name: 'Nova meta' });
        await dialog.getByLabel('Nome da meta').fill('Meta antiga');
        await dialog.getByLabel('Valor-alvo').pressSequentially('150000');
        await dialog.getByRole('button', { name: 'Criar meta' }).click();

        await expect(dialog.getByRole('alert').filter({ hasText: 'O app foi atualizado' })).toBeVisible();
        await expect(dialog.getByLabel('Nome da meta')).toHaveValue('Meta antiga');
        expect(await db.financialGoal.count({ where: { userId } })).toBe(0);
    } finally {
        await db.user.delete({ where: { id: userId } });
        await db.$disconnect();
    }
});
