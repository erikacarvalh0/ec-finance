import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('incomes are listed month by month over a period', async ({ context, page }) => {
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
        await db.category.createMany({
            data: ['Trabalho', 'Extra'].map((name) => ({ userId, name, type: 'INCOME' as const })),
        });
        await db.income.create({
            data: {
                userId,
                description: 'Salário',
                type: 'RECURRING',
                amountInCents: BigInt(500000),
                date: new Date('2020-06-05'),
                endsOn: new Date('2020-12-31'),
            },
        });
        const table = page.getByRole('region', { name: 'Histórico de entradas' });
        const rows = table.getByRole('row', { name: /Salário/ });
        const total = page.getByRole('group', { name: 'Total da tabela' });

        // Opens in the current month, where this salary has already ended.
        await page.goto('/incomes');
        await expect(page.getByText('Nenhuma entrada registrada.')).toBeVisible();

        // From one month to a custom period, through the filter itself.
        await page.goto('/incomes?month=2020-08');
        await expect(rows).toHaveCount(1);
        await expect(rows).toContainText('05/08/2020');
        await page.getByRole('combobox', { name: 'Período' }).click();
        await page.getByRole('option', { name: 'Personalizado' }).click();
        await expect(page).toHaveURL(/period=custom&from=2020-08&to=2020-08/);
        await page.getByRole('button', { name: /^De / }).click();
        await page.getByRole('button', { name: 'maio de 2020' }).click();
        await expect(page).toHaveURL(/from=2020-05&to=2020-08/);

        // One row for each month since June, newest first.
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(0)).toContainText('05/08/2020');
        await expect(rows.nth(2)).toContainText('05/06/2020');
        await expect(total).toHaveText(/^Total de 3 entradasR\$\s15\.000,00$/);
        await expect(page.getByRole('region', { name: 'Indicadores de entradas' })).toContainText('Total encontrado');

        // "Editar recebimento" starts in the month of the row, and changes that month only.
        await rows.nth(1).getByRole('button', { name: 'Ações de Salário' }).click();
        await page.getByRole('button', { name: 'Editar recebimento', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('combobox', { name: 'Mês' })).toHaveValue(/julho de 2020/i);
        await dialog.getByRole('combobox', { name: 'Situação' }).click();
        await page.getByRole('option', { name: 'Não recebida', exact: true }).click();
        await dialog.getByRole('button', { name: 'Salvar' }).click();
        await expect(rows.nth(1)).toContainText('Cancelado');
        await expect(rows.nth(0)).toContainText('Recebido');
        await expect(total).toContainText(/R\$\s10\.000,00/);

        // The category belongs to the income, so every month shows the new one.
        await rows
            .nth(0)
            .getByRole('button', { name: /Categoria de Salário/ })
            .click();
        await page.getByRole('button', { name: 'Trabalho' }).click();
        for (const index of [0, 1, 2]) await expect(rows.nth(index)).toContainText('Trabalho');

        // Selecting its three months changes one income.
        await table.getByRole('checkbox', { name: 'Selecionar todas as linhas' }).check();
        const bar = page.getByRole('region', { name: 'Ações em lote' });
        await expect(bar.getByText('3 linhas selecionadas')).toBeVisible();
        await bar.getByRole('combobox', { name: 'Categoria' }).click();
        await page.getByRole('option', { name: 'Extra' }).click();
        await bar.getByRole('button', { name: 'Alterar categoria' }).click();
        await expect(page.getByText('Categoria alterada em 1 entrada.')).toBeVisible();
        for (const index of [0, 1, 2]) await expect(rows.nth(index)).toContainText('Extra');
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
