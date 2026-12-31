import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test as base } from '@playwright/test';

// Keep fixture writes on the same disposable database as playwright.config.ts.
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

const test = base.extend<{ luz: { prisma: PrismaClient; userId: string } }>({
    luz: async ({ context }, use) => {
        const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
        const userId = randomUUID();
        const sessionToken = randomUUID();
        try {
            await prisma.user.create({ data: { id: userId } });
            await prisma.session.create({
                data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) },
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
            const expense = await prisma.expense.create({
                data: {
                    userId,
                    description: 'Luz',
                    amountInCents: BigInt(16000),
                    paymentMethod: 'PIX',
                    type: 'FIXED',
                    date: new Date('2020-10-30T00:00:00Z'),
                },
            });
            await prisma.expenseOccurrence.createMany({
                data: ['2020-10-01', '2020-11-01', '2020-12-01'].map((month) => ({
                    userId,
                    expenseId: expense.id,
                    dueMonth: new Date(month),
                    status: 'SETTLED' as const,
                })),
            });
            await use({ prisma, userId });
        } finally {
            await prisma.expense.deleteMany({ where: { userId } });
            await prisma.user.deleteMany({ where: { id: userId } });
            await prisma.$disconnect();
        }
    },
});

test('edits a recurring expense with paid months from the month on screen on', async ({ page, luz }) => {
    const row = page.getByRole('table').getByRole('row').filter({ hasText: 'Luz' });
    const edit = async () => {
        await row.getByRole('button', { name: 'Ações de Luz' }).click();
        await page.getByRole('button', { name: 'Editar despesa', exact: true }).click();
        return page.getByRole('dialog', { name: 'Editar despesa' });
    };

    await page.goto('/expenses?month=2020-12');
    const dialog = await edit();
    await expect(dialog.getByText('As alterações valem de dezembro de 2020 em diante.')).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Forma de pagamento' }).click();
    await page.getByRole('option', { name: 'Débito automático' }).click();
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText('Débito automático');
    await expect(row).toContainText('Paga');
    await expect(row).toContainText('30/12/2020');

    for (const [month, method, status] of [
        ['2020-10', 'Pix', 'Paga'],
        ['2020-11', 'Pix', 'Paga'],
        // Debited on its own since its due date passed.
        ['2021-01', 'Débito automático', 'Paga'],
    ]) {
        await page.goto(`/expenses?month=${month}`);
        await expect(row).toHaveCount(1);
        await expect(row).toContainText(method);
        await expect(row).toContainText(status);
    }

    const parts = await luz.prisma.expense.findMany({ where: { userId: luz.userId }, orderBy: { createdAt: 'asc' } });
    expect(parts.map((part) => [part.paymentMethod, part.startsOn?.toISOString().slice(0, 7) ?? null])).toEqual([
        ['PIX', null],
        ['AUTOMATIC_DEBIT', '2020-12'],
    ]);

    // The debit failed in January: it stays pending. In February it was not charged at all.
    for (const [month, item, status] of [
        ['2021-01', 'Marcar como pendente', 'Pendente'],
        ['2021-02', 'Remover deste mês', 'Cancelada'],
        ['2021-02', 'Restaurar neste mês', 'Paga'],
    ]) {
        await page.goto(`/expenses?month=${month}`);
        await row.getByRole('button', { name: 'Ações de Luz' }).click();
        await page.getByRole('button', { name: item, exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(row).toContainText(status);
        await page.reload();
        await expect(row).toContainText(status);
    }
});

test('archives a recurring expense from the month on screen on, never its history', async ({ page, luz }) => {
    const row = page.getByRole('table').getByRole('row').filter({ hasText: 'Luz' });
    await page.goto('/expenses?month=2020-12');
    await row.getByRole('button', { name: 'Ações de Luz' }).click();
    await page.getByRole('button', { name: 'Arquivar despesa', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Arquivar Luz de dezembro de 2020 em diante?' });
    await expect(dialog.getByText('Os meses anteriores não mudam.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByText('Despesa arquivada.')).toBeVisible();
    await expect(row).toHaveCount(0);

    await page.goto('/expenses?month=2020-11');
    await expect(row).toContainText('Paga');
    await expect(page.getByLabel('Indicadores de despesas')).toContainText('R$ 160,00');

    await page.goto('/expenses?month=2020-12&view=archived');
    await expect(row).toContainText('30/12/2020');
    expect(await luz.prisma.expense.count({ where: { userId: luz.userId, archivedAt: null } })).toBe(1);
});
