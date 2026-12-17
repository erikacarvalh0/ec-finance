import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

/** "YYYY-MM" of this month plus `offset`, in São Paulo. */
function period(offset = 0) {
    const [year, month] = new Date()
        .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
        .split('-')
        .map(Number);
    return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
}

test('"Despesas por categoria" follows the chosen period', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'E2E Reports categories', onboardedAt: new Date() } });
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
    try {
        const category = await db.category.create({ data: { userId, name: 'Viagem E2E' } });
        // Two months ago, with a category; this month, without one.
        await db.expense.createMany({
            data: [
                {
                    userId,
                    description: 'Passagem',
                    amountInCents: BigInt(80000),
                    date: new Date(period(-2) + '-10T00:00:00Z'),
                    type: 'VARIABLE',
                    paymentMethod: 'PIX',
                    categoryId: category.id,
                },
                {
                    userId,
                    description: 'Sem categoria',
                    amountInCents: BigInt(20000),
                    date: new Date(period() + '-01T00:00:00Z'),
                    type: 'VARIABLE',
                    paymentMethod: 'PIX',
                },
            ],
        });
        const card = page
            .locator('article')
            .filter({ has: page.getByRole('heading', { name: 'Despesas por categoria' }) });

        await page.goto(`/reports?from=${period(-2)}&to=${period()}`);
        await expect(card).toContainText('Viagem E2E');
        await expect(card.locator('dl')).toContainText('R$ 800,00');
        await expect(card.locator('dl')).toContainText('R$ 1.000,00');
        await expect(card).toContainText('R$ 200,00 em despesas sem categoria');

        await page.goto(`/reports?from=${period()}&to=${period()}`);
        await expect(card).not.toContainText('Viagem E2E');
        await expect(card).toContainText('Nenhum gasto categorizado registrado.');
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
