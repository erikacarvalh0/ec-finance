import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('clicking on a category changes it, in the three tables', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({
            data: { id: userId, name: 'E2E Category', onboardedAt: new Date(), categoriesInitializedAt: new Date() },
        });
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
        const category = (name: string, type: 'EXPENSE' | 'INCOME' = 'EXPENSE') =>
            db.category.create({ data: { userId, name, type, color: '#16C6A2' } });
        const [house, bonus] = [await category('E2E Casa'), await category('E2E Bônus', 'INCOME')];
        const connection = await db.bankConnection.create({
            data: { userId, provider: 'manual', externalItemId: userId },
        });
        const card = await db.creditCard.create({
            data: {
                userId,
                connectionId: connection.id,
                externalAccountId: `manual:${userId}`,
                name: 'Cartão E2E',
                closingDay: 28,
                dueDay: 5,
            },
        });
        const recurring = { userId, type: 'FIXED' as const, amountInCents: BigInt(1000) };
        const date = new Date('2020-10-10T00:00:00.000Z');
        await db.expense.create({ data: { ...recurring, description: 'Luz', paymentMethod: 'PIX', date } });
        await db.expense.create({
            data: { ...recurring, description: 'Streaming', paymentMethod: 'CREDIT', cardId: card.id, date },
        });
        await db.income.create({
            data: { userId, description: 'Prêmio', amountInCents: BigInt(1000), type: 'OTHER', date },
        });
        const change = async (of: string, name: string) => {
            await page.getByRole('button', { name: `Categoria de ${of}: Sem categoria` }).click();
            await page
                .getByRole('group', { name: `Mudar categoria de ${of}` })
                .getByRole('button', { name })
                .click();
            await expect(page.getByText('Categoria alterada.')).toBeVisible();
            const badge = page.getByRole('button', { name: `Categoria de ${of}: ${name}` });
            await expect(badge).toBeVisible();
            await page.reload();
            await expect(badge).toBeVisible();
        };

        await page.goto('/expenses?month=2020-12');
        await change('Luz', house.name);
        await page.goto('/cards/' + card.id + '/invoices/2020-12');
        await change('Streaming', house.name);
        // Both changed from December on.
        await page.goto('/expenses?month=2020-11');
        await expect(page.getByRole('button', { name: 'Categoria de Luz: Sem categoria' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Categoria de Streaming: Sem categoria' })).toBeVisible();
        await page.goto('/expenses?month=2021-01');
        await expect(page.getByRole('button', { name: 'Categoria de Luz: E2E Casa' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Categoria de Streaming: E2E Casa' })).toBeVisible();

        await page.goto('/incomes?month=2020-10');
        await change('Prêmio', bonus.name);
    } finally {
        await db.expense.deleteMany({ where: { userId } });
        await db.income.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
