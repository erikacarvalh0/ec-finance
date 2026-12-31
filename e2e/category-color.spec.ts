import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('a new category takes a picked color and derives its icon background', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Category color' } });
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
        await page.goto('/settings');
        const dialog = page.getByRole('dialog', { name: 'Nova categoria' });
        // A click before hydration is lost; retry until the dialog opens.
        await expect(async () => {
            await page.getByRole('button', { name: 'Nova categoria' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();
        await dialog.getByLabel('Nome').fill('E2E Pets');
        await dialog.getByRole('radio', { name: 'Laranja' }).click();
        await expect(dialog.getByText('Cor: Laranja')).toBeVisible();
        await dialog.getByRole('searchbox', { name: 'Emoji' }).fill('cachorro');
        await dialog.getByRole('radio', { name: 'Patinhas' }).click();
        await dialog.getByRole('button', { name: /salvar categoria/i }).click();

        await expect(page.getByText('Categorias atualizadas.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Editar E2E Pets' })).toBeVisible();
        await expect(page.getByRole('row').filter({ hasText: 'E2E Pets' })).toContainText('🐾');
        const saved = await db.category.findFirstOrThrow({ where: { userId, name: 'E2E Pets' } });
        expect(saved).toMatchObject({ color: '#FF7043', iconBackground: '#FFE5DD', icon: '🐾' });
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
