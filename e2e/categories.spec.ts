import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('category changes reach financial forms and dashboard', async ({ page, context }, testInfo) => {
    test.setTimeout(90000);
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Categories' } });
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
        const response = await page.request.post('/api/settings/categories', {
            data: {
                action: 'create',
                type: 'INCOME',
                category: { name: 'E2E Income', color: '#16C6A2', icon: 'wallet' },
            },
        });
        expect(response.ok()).toBeTruthy();
        const incomeCategory = await db.category.findFirstOrThrow({ where: { userId, name: 'E2E Income' } });
        const expenseCategory = await db.category.findFirstOrThrow({
            where: { userId, type: 'EXPENSE', name: 'Moradia' },
        });
        await page.goto('/incomes');
        const trigger = page.getByRole('button', { name: 'Nova entrada' });
        await trigger.click();
        const dialog = page.getByRole('dialog', { name: 'Nova entrada' });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('textbox', { name: 'Descrição' })).toBeFocused();
        // Same pattern as the expense form: saving stays disabled until the required fields are valid.
        await expect(dialog.getByRole('button', { name: 'Salvar entrada' })).toBeDisabled();
        // Tab from the last enabled control wraps to the close button.
        await dialog.getByRole('button', { name: 'Abrir calendário' }).focus();
        await page.keyboard.press('Tab');
        await expect(dialog.getByRole('button', { name: 'Fechar' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
        await expect(trigger).toBeFocused();
        await trigger.click();
        await dialog.getByRole('textbox', { name: 'Descrição' }).fill('Teste descarte');
        page.once('dialog', (confirmation) => confirmation.dismiss());
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        page.once('dialog', (confirmation) => confirmation.accept());
        await dialog.getByRole('button', { name: 'Fechar' }).click();
        await expect(dialog).not.toBeVisible();
        await expect(trigger).toBeFocused();
        await trigger.click();
        await dialog.getByRole('combobox', { name: 'Categoria' }).click();
        await expect(page.getByRole('option', { name: 'E2E Income' })).toHaveCount(1);
        await page.keyboard.press('Escape');
        await dialog.getByRole('button', { name: 'Fechar' }).click();
        await expect(dialog).not.toBeVisible();
        // The history filter is an ECDS Select: options render once the combobox opens.
        const historyCategory = page
            .locator('section[aria-labelledby="income-history-title"]')
            .getByRole('combobox', { name: 'Categoria' });
        await historyCategory.click();
        await expect(page.getByRole('option', { name: 'E2E Income' })).toHaveCount(1);
        await page.keyboard.press('Escape');
        const created = await page.request.post('/api/incomes', {
            data: { type: 'OTHER', amountInCents: '10000', categoryId: incomeCategory.id },
        });
        expect(created.status()).toBe(201);
        const rejected = await page.request.post('/api/incomes', {
            data: { type: 'OTHER', amountInCents: '10000', categoryId: expenseCategory.id },
        });
        expect(rejected.status()).toBe(404);
        const salary = await page.request.post('/api/incomes', {
            data: { type: 'SALARY', amountInCents: '10000', categoryId: expenseCategory.id, description: 'E2E Salary' },
        });
        expect(salary.status()).toBe(201);
        const salaryRecord = await db.income.findFirstOrThrow({
            where: { userId, description: 'E2E Salary' },
            include: { category: true },
        });
        expect(salaryRecord.category).toMatchObject({ userId, type: 'INCOME', name: 'Salário' });
        await page.reload();
        await expect(page.getByRole('cell', { name: 'E2E Income', exact: true }).first()).toBeVisible();
        await db.expense.create({
            data: {
                userId,
                description: 'E2E Housing',
                amountInCents: BigInt(10000),
                type: 'VARIABLE',
                paymentMethod: 'PIX',
                categoryId: expenseCategory.id,
                date: new Date('2020-01-10T00:00:00Z'),
            },
        });
        await page.goto('/?month=2020-01');
        const distribution = page.getByRole('region', { name: 'Distribuição por categoria' });
        const housing = distribution.getByRole('listitem').filter({
            has: page.getByText('Moradia', { exact: true }),
        });
        await expect(distribution.getByRole('tab', { name: 'Despesas' })).toHaveAttribute('aria-selected', 'true');
        await expect(housing).toHaveCount(1);
        await expect(housing).toBeVisible();
        await expect(housing).toContainText(/R\$\s*100,00\s*·\s*100,00%/);

        const flow = page.getByRole('region', { name: 'Fluxo de caixa do mês' });
        await expect(flow).toBeVisible();
        await page.setViewportSize({ width: 1440, height: 900 });
        await expect
            .poll(async () => {
                const left = await flow.boundingBox();
                const right = await distribution.boundingBox();
                return !!left && !!right && Math.abs(left.y - right.y) < 2 && right.x >= left.x + left.width;
            })
            .toBe(true);
        await page.setViewportSize({ width: 390, height: 900 });
        await expect
            .poll(async () => {
                const top = await flow.boundingBox();
                const bottom = await distribution.boundingBox();
                return !!top && !!bottom && bottom.y >= top.y + top.height;
            })
            .toBe(true);
        await page.setViewportSize({ width: 1440, height: 900 });
        const flowBefore = await flow.innerText();
        await distribution.getByRole('tab', { name: 'Entradas' }).click();
        await expect(distribution.getByRole('tab', { name: 'Entradas' })).toHaveAttribute('aria-selected', 'true');
        await expect(distribution.getByText('Nenhuma entrada categorizada neste período')).toBeVisible();
        await expect(housing).toHaveCount(0);
        await expect(flow).toHaveText(flowBefore, { useInnerText: true });
        await distribution.getByRole('tab', { name: 'Despesas' }).click();
        await expect(housing).toBeVisible();
        await expect(flow).toHaveText(flowBefore, { useInnerText: true });
        await page.goto('/settings');
        await expect(page.getByRole('heading', { name: 'Categorias', exact: true })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: 900 });
            const main = page.locator('main');
            await expect(main).toBeVisible();
            await testInfo.attach(`settings-${width}`, {
                body: await main.screenshot({ animations: 'disabled' }),
                contentType: 'image/png',
            });
        }
    } finally {
        await db.income.deleteMany({ where: { userId } });
        await db.expense.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
