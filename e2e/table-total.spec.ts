import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the last line of a filtered table totals every page', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({
            data: { id: userId, name: 'E2E Total', onboardedAt: new Date(), categoriesInitializedAt: new Date() },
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
        const market = await db.category.create({
            data: { userId, name: 'Mercado', type: 'EXPENSE', color: '#16C6A2' },
        });
        const expense = { userId, paymentMethod: 'PIX' as const, type: 'VARIABLE' as const };
        const date = new Date('2020-12-10T00:00:00.000Z');
        await db.expense.createMany({
            data: Array.from({ length: 40 }, (_, index) => ({
                ...expense,
                description: `Compra ${index + 1}`,
                amountInCents: BigInt(1050),
                categoryId: market.id,
                date,
            })),
        });
        await db.expense.create({ data: { ...expense, description: 'Aluguel', amountInCents: BigInt(100000), date } });
        await db.income.createMany({
            data: Array.from({ length: 12 }, (_, index) => ({
                userId,
                description: `Entrada ${index + 1}`,
                amountInCents: BigInt(1000),
                type: 'OTHER' as const,
                date,
            })),
        });
        await db.investment.create({
            data: {
                userId,
                name: 'Caixinha',
                type: 'Renda fixa',
                institution: 'Nubank',
                snapshots: { create: { amountInCents: BigInt(250000), recordedAt: date } },
            },
        });
        await db.investment.create({ data: { userId, name: 'Ações', type: 'Ações', institution: 'Corretora' } });
        const total = page.getByRole('group', { name: 'Total da tabela' });

        await page.goto(`/expenses?month=2020-12&categoryId=${market.id}`);
        await expect(total).toHaveText(/^Total de 40 despesas \(todas as páginas\)R\$\s420,00$/);
        await page.getByRole('button', { name: 'Próxima' }).click();
        await expect(page.getByText('Exibindo 26–40 de 40 despesas')).toBeVisible();
        await expect(total).toHaveText(/^Total de 40 despesas \(todas as páginas\)R\$\s420,00$/);
        await page.goto('/expenses?month=2020-12&search=aluguel');
        await expect(total).toHaveText(/^Total de 1 despesaR\$\s1\.000,00$/);
        await page.goto('/expenses?month=2020-12&search=nada');
        await expect(page.getByText('Nenhuma despesa registrada.')).toBeVisible();
        await expect(total).toHaveCount(0);

        await page.goto('/incomes?month=2020-12&size=10&page=2');
        await expect(total).toHaveText(/^Total de 12 entradas \(todas as páginas\)R\$\s120,00$/);

        await page.goto('/investments');
        await expect(total).toHaveText(/^Total de 1 investimento1 sem saldo não entra na somaR\$\s2\.500,00$/);
        await page.goto('/investments?institution=Nubank');
        await expect(total).toHaveText(/^Total de 1 investimentoR\$\s2\.500,00$/);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
