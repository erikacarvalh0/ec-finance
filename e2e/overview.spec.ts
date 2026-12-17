import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the overview shows budgets, fixed expenses and goals above the forecast', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Overview', onboardedAt: new Date() } });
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
        await page.goto('/');
        const main = page.getByRole('main');
        await expect(main.getByText('Nenhuma meta cadastrada.')).toBeVisible();

        await db.financialGoal.createMany({
            data: [
                { userId, name: 'Viagem E2E', targetInCents: BigInt(1000000), savedInCents: BigInt(250000) },
                { userId, name: 'Reserva E2E', targetInCents: BigInt(2000000), savedInCents: BigInt(1500000) },
            ],
        });
        await db.expense.create({
            data: {
                userId,
                description: 'Aluguel E2E',
                amountInCents: BigInt(180000),
                type: 'FIXED',
                paymentMethod: 'PIX',
                date: new Date(),
            },
        });
        await page.reload();
        const goals = main.getByRole('region', { name: 'Metas' });
        await expect(goals.getByRole('listitem').filter({ hasText: 'Viagem E2E' })).toContainText('25%');
        await expect(goals).toContainText(/R\$\s17\.500,00/);
        await expect(goals.getByRole('link', { name: /Ver todas as metas \(2\)/ })).toHaveAttribute('href', '/goals');
        await expect(main.getByText(/Compras (do|por) cartão/)).toHaveCount(0);

        const box = async (name: string) =>
            (await main
                .getByRole('heading', { name, exact: true })
                .locator('xpath=ancestor::*[contains(@class,"card")][last()]')
                .boundingBox())!;
        const flow = await box('Fluxo de caixa do mês');
        const categories = await box('Distribuição por categoria');
        expect(Math.abs(flow.width - categories.width)).toBeLessThan(1);
        expect(categories.y).toBe(flow.y);
        const [budgets, fixed, goalsCard, forecast] = [
            await box('Orçamentos deste mês'),
            await box('Despesas fixas do mês'),
            await box('Metas'),
            await box('Previsão dos próximos meses'),
        ];
        expect(budgets.y).toBeGreaterThan(flow.y + flow.height);
        expect([fixed.y, goalsCard.y]).toEqual([budgets.y, budgets.y]);
        expect(forecast.y).toBeGreaterThan(budgets.y + budgets.height);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
