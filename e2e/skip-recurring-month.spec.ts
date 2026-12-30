import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test as base } from '@playwright/test';

// Keep fixture writes on the same disposable database as playwright.config.ts.
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

const test = base.extend<{ gym: { prisma: PrismaClient; expenseId: string } }>({
    gym: async ({ context }, use) => {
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
            const base = { userId, paymentMethod: 'PIX' as const, type: 'FIXED' as const };
            const date = new Date('2020-10-05T00:00:00Z');
            const gym = await prisma.expense.create({
                data: { ...base, description: 'Academia', amountInCents: BigInt(10000), date },
            });
            await prisma.expense.create({
                data: { ...base, description: 'Aluguel', amountInCents: BigInt(50000), date },
            });
            await use({ prisma, expenseId: gym.id });
        } finally {
            await prisma.expense.deleteMany({ where: { userId } });
            await prisma.user.deleteMany({ where: { id: userId } });
            await prisma.$disconnect();
        }
    },
});

test('removes a recurring expense from one month only, and restores it', async ({ page, gym }) => {
    const row = page.getByRole('table').getByRole('row').filter({ hasText: 'Academia' });
    const indicators = page.getByLabel('Indicadores de despesas');

    await page.goto('/expenses?month=2020-12');
    await expect(indicators).toContainText('R$ 600,00');
    await row.getByRole('button', { name: 'Ações de Academia' }).click();
    await page.getByRole('button', { name: 'Remover deste mês' }).click();
    const removal = page.getByRole('dialog', { name: 'Remover Academia de dezembro de 2020?' });
    await removal.getByRole('button', { name: 'Confirmar' }).click();
    await expect(removal).toHaveCount(0);
    await expect(row).toContainText('Cancelada');
    await expect(indicators).toContainText('R$ 500,00');

    // The months around it keep the expense.
    for (const month of ['2020-11', '2021-01']) {
        await page.goto(`/expenses?month=${month}`);
        await expect(row).toContainText('Pendente');
        await expect(indicators).toContainText('R$ 600,00');
    }

    await page.goto('/expenses?month=2020-12');
    await row.getByRole('button', { name: 'Ações de Academia' }).click();
    await page.getByRole('button', { name: 'Restaurar neste mês' }).click();
    await page
        .getByRole('dialog', { name: 'Restaurar Academia em dezembro de 2020?' })
        .getByRole('button', { name: 'Confirmar' })
        .click();
    await expect(row).toContainText('Pendente');
    await expect(indicators).toContainText('R$ 600,00');

    const occurrences = await gym.prisma.expenseOccurrence.findMany({ where: { expenseId: gym.expenseId } });
    expect(occurrences.map(({ dueMonth, status }) => [dueMonth.toISOString().slice(0, 7), status])).toEqual([
        ['2020-12', 'PENDING'],
    ]);
});
