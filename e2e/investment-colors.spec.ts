import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('each investment type has the same color family in the chart and in the table', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    // Chart color, and the tag's tint of it (18% over white).
    const types = {
        'Renda Fixa': ['rgb(0, 119, 122)', 'rgb(209, 231, 231)'],
        'Tesouro Direto': ['rgb(88, 201, 212)', 'rgb(225, 245, 247)'],
        'Renda Variável': ['rgb(255, 101, 132)', 'rgb(255, 227, 233)'],
        Outros: ['rgb(245, 166, 35)', 'rgb(253, 239, 215)'],
    };
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Colors', onboardedAt: new Date() } });
        await db.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
        for (const [index, type] of Object.keys(types).entries()) {
            const { id } = await db.investment.create({ data: { userId, type, name: 'Investimento ' + index } });
            await db.investmentSnapshot.create({
                data: {
                    investmentId: id,
                    userId,
                    amountInCents: BigInt(100000 * (index + 1)),
                    recordedAt: new Date(Date.now() - 86400000),
                },
            });
        }
        await context.addCookies([
            {
                name: 'authjs.session-token',
                value: sessionToken,
                url: 'http://127.0.0.1:3100',
                httpOnly: true,
                sameSite: 'Lax',
            },
        ]);
        await page.goto('/investments');
        const charts = page.getByRole('region', { name: 'Gráficos da carteira' });
        const table = page.getByRole('region', { name: 'Carteira de investimentos' });
        for (const [type, [chart, tag]] of Object.entries(types)) {
            const legend = charts.getByRole('listitem').filter({ hasText: type });
            await expect(legend.locator('span').first()).toHaveCSS('background-color', chart);
            await expect(table.getByText(type, { exact: true })).toHaveCSS('background-color', tag);
        }
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
