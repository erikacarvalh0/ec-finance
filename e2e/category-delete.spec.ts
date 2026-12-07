import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('a category in use lists its records and moves them before it is deleted', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Category delete' } });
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
        const target = await db.category.findFirstOrThrow({ where: { userId, type: 'EXPENSE', name: 'Moradia' } });
        const source = await db.category.create({ data: { userId, type: 'EXPENSE', name: 'E2E Viagem' } });
        await db.expense.create({
            data: {
                userId,
                description: 'Passagem aérea',
                amountInCents: BigInt(89990),
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                date: new Date('2026-11-20'),
                categoryId: source.id,
            },
        });
        await page.reload();

        await page.getByRole('button', { name: 'Excluir E2E Viagem' }).click();
        const dialog = page.getByRole('dialog', { name: 'Excluir categoria' });
        await expect(dialog.getByText('E2E Viagem está em uso: 1 despesa.', { exact: false })).toBeVisible();
        const records = dialog.getByRole('table', { name: 'Registros que usam E2E Viagem' });
        await expect(records.getByRole('row', { name: /Passagem aérea/ })).toContainText('R$ 899,90');

        await dialog.getByRole('combobox', { name: 'Mover registros para' }).click();
        await page.getByRole('option', { name: 'Moradia' }).click();
        await dialog.getByRole('button', { name: 'Mover e excluir' }).click();

        await expect(page.getByText('Categorias atualizadas.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Excluir E2E Viagem' })).toHaveCount(0);
        expect(await db.category.count({ where: { id: source.id } })).toBe(0);
        expect(await db.expense.count({ where: { userId, categoryId: target.id } })).toBe(1);
    } finally {
        await db.expense.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
