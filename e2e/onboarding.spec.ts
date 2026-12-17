import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test as base } from '@playwright/test';

// Keep fixture writes on the same disposable database as playwright.config.ts.
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

const test = base.extend<{ seed: { prisma: PrismaClient; userId: string } }>({
    seed: async ({ context }, use) => {
        const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
        const userId = randomUUID();
        const sessionToken = randomUUID();

        try {
            await prisma.user.create({ data: { id: userId } });
            await prisma.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
            await context.addCookies([
                {
                    name: 'authjs.session-token',
                    value: sessionToken,
                    url: 'http://127.0.0.1:3100',
                    httpOnly: true,
                    sameSite: 'Lax',
                },
            ]);
            await use({ prisma, userId });
        } finally {
            await prisma.user.deleteMany({ where: { id: userId } });
            await prisma.$disconnect();
        }
    },
});

test('a new account follows the first steps until the checklist goes away', async ({ page, seed }) => {
    const summary = (remaining: string) => page.getByText(`Você está a ${remaining} de organizar sua vida financeira`);

    await page.goto('/expenses');
    await expect(summary('5 passos')).toBeVisible();
    await summary('5 passos').click();
    await page.getByRole('link', { name: 'Cadastrar categorias' }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(summary('4 passos')).toBeVisible();

    await page.getByRole('link', { name: 'Cadastrar cartão' }).click();
    await expect(page).toHaveURL(/\/cards$/);
    await expect(summary('3 passos')).toBeVisible();

    // The overview does not count yet: incomes and expenses are still empty.
    // Its visit is recorded before the data below exists; recorded later, it would finish the checklist at once.
    const visit = page.waitForResponse(
        (response) =>
            response.url().endsWith('/api/onboarding') && response.request().postData() === '{"pathname":"/"}',
    );
    await page.getByRole('link', { name: 'Acompanhar seu saldo' }).click();
    await expect(page).toHaveURL(/\/$/);
    await visit;
    await expect(summary('3 passos')).toBeVisible();

    await seed.prisma.income.create({
        data: {
            userId: seed.userId,
            description: 'Salário',
            amountInCents: BigInt(500000),
            type: 'OTHER',
            date: new Date(),
        },
    });
    await seed.prisma.expense.create({
        data: {
            userId: seed.userId,
            description: 'Mercado',
            amountInCents: BigInt(10000),
            paymentMethod: 'PIX',
            type: 'VARIABLE',
            date: new Date(),
        },
    });
    await page.getByRole('link', { name: 'Cadastrar despesas' }).click();
    await expect(page).toHaveURL(/\/expenses$/);
    await expect(summary('1 passo')).toBeVisible();

    await page.getByRole('link', { name: 'Acompanhar seu saldo' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(/de organizar sua vida financeira/)).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page.getByText(/de organizar sua vida financeira/)).toHaveCount(0);
    expect(await seed.prisma.onboardingProgress.findUnique({ where: { userId: seed.userId } })).toBeNull();
});

test('saving the first income updates the checklist without reloading the page', async ({ page, seed }) => {
    void seed; // signs in a new account
    const summary = (remaining: string) => page.getByText(`Você está a ${remaining} de organizar sua vida financeira`);
    const today = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

    await page.goto('/incomes');
    await expect(summary('5 passos')).toBeVisible();

    await page
        .getByRole('button', { name: /nova entrada/i })
        .first()
        .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Descrição').fill('Primeiro salário');
    await dialog.getByLabel('Valor', { exact: true }).fill('3500,00');
    await dialog.getByLabel('Data', { exact: true }).fill(today);
    await dialog.getByRole('combobox', { name: 'Tipo' }).click();
    await page.getByRole('option', { name: 'Recorrente' }).click();
    await dialog.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: 'Salário' }).click();
    await dialog.getByRole('button', { name: 'Salvar entrada' }).click();

    await expect(page.getByRole('row').filter({ hasText: 'Primeiro salário' })).toHaveCount(1);
    await expect(summary('4 passos')).toBeVisible();
});
