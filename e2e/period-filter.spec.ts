import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('expenses are searched over several months, and changed from the month of a row', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({
            data: { id: userId, name: 'E2E Período', onboardedAt: new Date(), categoriesInitializedAt: new Date() },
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
        const category = (name: string) => db.category.create({ data: { userId, name, type: 'EXPENSE' } });
        const streaming = await category('Streaming');
        await category('Lazer');
        const expense = { userId, paymentMethod: 'PIX' as const, amountInCents: BigInt(4000) };
        await db.expense.createMany({
            data: [
                {
                    ...expense,
                    description: 'Netflix',
                    type: 'FIXED',
                    categoryId: streaming.id,
                    date: new Date('2020-05-10'),
                    endsOn: new Date('2020-12-31'),
                },
                { ...expense, description: 'Mercado', type: 'VARIABLE', date: new Date('2020-07-10') },
            ],
        });
        const total = page.getByRole('group', { name: 'Total da tabela' });
        const found = page.getByRole('region', { name: 'Indicadores de despesas' });

        // From one month to a custom period, through the filter itself.
        await page.goto('/expenses?month=2020-08&search=netflix');
        await expect(total).toHaveText(/^Total de 1 despesaR\$\s40,00$/);
        await page.getByRole('combobox', { name: 'Período' }).click();
        await page.getByRole('option', { name: 'Personalizado' }).click();
        await expect(page).toHaveURL(/period=custom&from=2020-08&to=2020-08/);
        await page.getByRole('button', { name: /^De / }).click();
        await page.getByRole('button', { name: 'junho de 2020' }).click();
        await expect(page).toHaveURL(/from=2020-06&to=2020-08.*search=netflix/);
        await expect(total).toHaveText(/^Total de 3 despesasR\$\s120,00$/);
        await expect(found).toContainText('Total encontrado');
        await expect(found).toContainText(/Média por mês/);

        // Out of order: it says so, and what was found stays.
        await page.getByRole('button', { name: /^Até / }).click();
        await page.getByRole('button', { name: 'maio de 2020' }).click();
        await expect(page.getByText('O mês inicial precisa vir antes do final.')).toBeVisible();
        await expect(page).toHaveURL(/from=2020-06&to=2020-08/);
        await expect(total).toHaveText(/^Total de 3 despesas/);

        // Newest first; a category changes from the month of its row on.
        await page.goto('/expenses?period=custom&from=2020-06&to=2020-08&search=netflix');
        const rows = page.getByRole('group', { name: 'Despesas' }).getByRole('row', { name: /Netflix/ });
        await expect(rows.nth(0)).toContainText('10/08/2020');
        await expect(rows.nth(2)).toContainText('10/06/2020');
        await rows
            .nth(1)
            .getByRole('button', { name: /Categoria de Netflix/ })
            .click();
        await page.getByRole('button', { name: 'Lazer' }).click();
        await expect(rows.nth(0)).toContainText('Lazer');
        await expect(rows.nth(1)).toContainText('Lazer');
        await expect(rows.nth(2)).toContainText('Streaming');
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
