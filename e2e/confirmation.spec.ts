import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('confirmations float at the bottom of the window, above the page', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Confirmation', onboardedAt: new Date() } });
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
        await page.goto('/investments');
        await page.getByRole('button', { name: 'Novo investimento' }).click();
        const dialog = page.getByRole('dialog', { name: 'Novo investimento' });
        await dialog.getByRole('textbox', { name: 'Descrição' }).fill('Caixinha');
        await dialog.getByRole('textbox', { name: 'Valor aplicado' }).pressSequentially('1000000');
        await dialog.getByRole('combobox', { name: 'Tipo' }).click();
        await page.getByRole('option', { name: 'Renda Fixa' }).click();
        await dialog.getByRole('button', { name: 'Cadastrar investimento' }).click();

        const banner = page.locator('[popover]', { hasText: 'Investimento cadastrado.' });
        await expect(banner).toBeVisible();
        // The top layer is what keeps it above everything, open dialogs included.
        expect(await banner.evaluate((element) => element.matches(':popover-open'))).toBe(true);
        const box = (await banner.boundingBox())!;
        const { width, height } = page.viewportSize()!;
        expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
        expect(height - (box.y + box.height)).toBeLessThan(32);
        expect(height - (box.y + box.height)).toBeGreaterThan(0);
        await expect(banner).toHaveCount(0, { timeout: 8000 });

        // Editing closes the dialog that holds the form; the confirmation still shows.
        await db.expense.create({
            data: {
                userId,
                description: 'Mercado E2E',
                amountInCents: BigInt(5000),
                type: 'VARIABLE',
                paymentMethod: 'PIX',
                date: new Date(),
            },
        });
        await page.goto('/expenses');
        await page.getByRole('button', { name: /Ações de Mercado E2E/ }).click();
        await page.getByRole('button', { name: 'Editar' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Salvar alterações' }).click();
        await expect(page.getByText('Alterações salvas.')).toBeVisible();
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
