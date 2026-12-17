import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('a new investment picks a known institution or names a new one', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Institution', onboardedAt: new Date() } });
        await db.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
        await db.investment.create({ data: { userId, name: 'CDB', type: 'Renda Fixa', institution: 'Wise' } });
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

        const institution = dialog.getByRole('combobox', { name: 'Instituição' });
        await institution.click();
        await expect(page.getByRole('option', { name: 'Wise' })).toBeVisible();
        await page.getByRole('option', { name: 'Outra instituição' }).click();
        await dialog.getByRole('textbox', { name: 'Nome da instituição' }).fill('Banco Novo');
        await dialog.getByRole('button', { name: 'Cadastrar investimento' }).click();
        await expect(page.getByText('Investimento cadastrado.')).toBeVisible();
        expect(await db.investment.findFirst({ where: { userId, name: 'Caixinha' } })).toMatchObject({
            institution: 'Banco Novo',
        });
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
