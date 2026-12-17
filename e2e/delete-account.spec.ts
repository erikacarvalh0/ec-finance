import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

// Keep fixture writes on the same disposable database as playwright.config.ts.
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

test('deleting the account erases the user and their data, then signs out', async ({ context, page }) => {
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
        await prisma.expense.create({
            data: {
                userId,
                description: 'Feira',
                amountInCents: BigInt(1000),
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                date: new Date(),
            },
        });

        await page.goto('/settings');
        await page.getByRole('button', { name: 'Excluir conta', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Excluir conta' });
        const confirm = dialog.getByRole('button', { name: 'Excluir conta permanentemente' });
        await expect(confirm).toBeDisabled();

        await dialog.getByLabel('Confirmação').fill('EXCLUIR');
        await confirm.click();

        await expect(page).toHaveURL(/\/sign-in/);
        expect(await prisma.user.findUnique({ where: { id: userId } })).toBeNull();
        expect(await prisma.expense.count({ where: { userId } })).toBe(0);

        // The old session no longer opens private pages.
        await page.goto('/expenses');
        await expect(page).toHaveURL(/\/sign-in/);
    } finally {
        await prisma.user.deleteMany({ where: { id: userId } });
        await prisma.$disconnect();
    }
});

test('an old session must sign in again before deleting the account', async ({ context, page }) => {
    const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();

    try {
        await prisma.user.create({ data: { id: userId } });
        await prisma.session.create({
            data: {
                userId,
                sessionToken,
                expires: new Date(Date.now() + 3600000),
                createdAt: new Date(Date.now() - 3600000),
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
        await page.route('https://accounts.google.com/**', (route) =>
            route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Google</p>' }),
        );

        const response = await context.request.delete('http://127.0.0.1:3100/api/account', {
            data: { confirmation: 'EXCLUIR' },
        });
        expect(response.status()).toBe(403);

        await page.goto('/settings');
        await page.getByRole('button', { name: 'Excluir conta', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Entre de novo para continuar' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Entrar de novo' }).click();
        await expect(page).toHaveURL(/accounts\.google\.com/);

        expect(await prisma.session.count({ where: { userId } })).toBe(0);
        expect(await prisma.user.count({ where: { id: userId } })).toBe(1);
    } finally {
        await prisma.user.deleteMany({ where: { id: userId } });
        await prisma.$disconnect();
    }
});
