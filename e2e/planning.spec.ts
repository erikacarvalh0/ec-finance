import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

/*
 * Planejamento answers "how much is left in the coming months" with no input,
 * from the same month ledger as Despesas and Entradas (#355).
 */

const db = new PrismaClient({
    datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
});
const userId = randomUUID();

test.afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
});

/** "YYYY-MM" of this month plus `offset`, in São Paulo. */
function period(offset = 0) {
    const [year, month] = new Date()
        .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
        .split('-')
        .map(Number);
    const date = new Date(Date.UTC(year, month - 1 + offset, 1));
    return date.toISOString().slice(0, 7);
}
const monthName = (p: string) =>
    new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(p + '-01T00:00:00Z'),
    );

test('shows the coming months without input, matches Despesas and Entradas, and simulates', async ({
    page,
    context,
}) => {
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'Planejamento', onboardedAt: new Date() } });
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
    const first = new Date(period() + '-01T00:00:00Z');
    // A monthly income and rent, plus a one-off expense that puts this month in the red.
    await db.income.create({
        data: { userId, type: 'RECURRING', amountInCents: BigInt(500000), description: 'Salário', date: first },
    });
    await db.expense.createMany({
        data: [
            {
                userId,
                description: 'Aluguel',
                amountInCents: BigInt(300000),
                paymentMethod: 'PIX',
                type: 'FIXED',
                date: first,
            },
            {
                userId,
                description: 'Conserto',
                amountInCents: BigInt(250000),
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                date: first,
            },
        ],
    });

    await page.goto('/forecast');
    await expect(page.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeVisible();
    await expect(page.getByText('em desenvolvimento')).toHaveCount(0);
    await expect(page.getByText(/concilia/i)).toHaveCount(0);

    const summary = page.getByRole('region', { name: 'Resumo dos próximos meses' });
    await expect(summary).toContainText('1 de 6');
    await expect(summary).toContainText(monthName(period()));

    const table = page.getByRole('region', { name: 'Saldo mês a mês' });
    const tag = (text: string) =>
        table
            .getByText(text, { exact: true })
            .first()
            .evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(await tag('Registrado')).toBe('rgb(221, 246, 235)');
    expect(await tag('Mês atual')).toBe('rgb(224, 240, 255)');
    expect(new Set([await tag('Registrado'), await tag('Mês atual'), await tag('Previsão')]).size).toBe(3);
    const thisMonth = table.getByRole('row').filter({ hasText: monthName(period()) });
    await expect(thisMonth).toContainText('R$ 5.000,00');
    await expect(thisMonth).toContainText('R$ 5.500,00');
    const nextMonth = table.getByRole('row').filter({ hasText: monthName(period(1)) });
    await expect(nextMonth).toContainText('R$ 2.000,00');

    // The month's entries, read-only.
    await thisMonth.getByRole('button', { name: `Ações de ${monthName(period())}` }).click();
    await page.getByRole('button', { name: 'Ver lançamentos' }).click();
    const dialog = page.getByRole('dialog', { name: new RegExp(`^${monthName(period())}$`, 'i') });
    await expect(dialog).toContainText('Aluguel');
    await expect(dialog).toContainText('Salário');
    await expect(dialog.getByRole('combobox')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // One simulation: incomes +10% → next month 5.500 − 3.000.
    await page.getByRole('button', { name: 'Simular cenário' }).click();
    const simulation = page.getByRole('dialog', { name: 'Simular cenário' });
    await simulation.getByLabel('Entradas (%)').fill('10');
    await simulation.getByRole('button', { name: 'Simular' }).click();
    await expect(simulation).toHaveCount(0);
    await expect(table.getByRole('columnheader', { name: 'Saldo simulado' })).toBeVisible();
    await expect(nextMonth).toContainText('R$ 2.500,00');
    await page.getByRole('button', { name: 'Remover simulação' }).click();
    await expect(table.getByRole('columnheader', { name: 'Saldo simulado' })).toHaveCount(0);

    // The same totals as Despesas and Entradas for this month.
    await page.goto('/expenses');
    await expect(page.getByRole('region', { name: 'Indicadores de despesas' })).toContainText('R$ 5.500,00');
    await page.goto('/incomes');
    await expect(page.getByRole('region', { name: 'Indicadores de entradas' })).toContainText('R$ 5.000,00');
});

test('expects an imported purchase marked as fixed in the coming months', async ({ page, context }) => {
    const ownerId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: ownerId, name: 'Planejamento fixas', onboardedAt: new Date() } });
    try {
        await db.session.create({
            data: { userId: ownerId, sessionToken, expires: new Date(Date.now() + 3600000) },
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
        const connection = await db.bankConnection.create({
            data: { userId: ownerId, provider: 'test', externalItemId: randomUUID() },
        });
        const card = await db.creditCard.create({
            data: {
                userId: ownerId,
                connectionId: connection.id,
                externalAccountId: randomUUID(),
                name: 'Cartão fixas',
                closingDay: 25,
                dueDay: 5,
            },
        });
        const bought = new Date(period() + '-01T00:00:00Z');
        const purchase = {
            userId: ownerId,
            cardId: card.id,
            source: 'IMPORTED' as const,
            paymentMethod: 'CREDIT' as const,
            date: bought,
        };
        await db.expense.createMany({
            data: [
                { ...purchase, description: 'Streaming', amountInCents: BigInt(4990), type: 'FIXED', externalId: 'a' },
                {
                    ...purchase,
                    description: 'Mercado',
                    amountInCents: BigInt(10000),
                    type: 'VARIABLE',
                    externalId: 'b',
                },
            ],
        });

        await page.goto('/forecast');
        const table = page.getByRole('region', { name: 'Saldo mês a mês' });
        await expect(table.getByRole('row').filter({ hasText: monthName(period()) })).toContainText('R$ 149,90');
        const next = table.getByRole('row').filter({ hasText: monthName(period(1)) });
        await expect(next).toContainText('R$ 49,90');
        await next.getByRole('button', { name: `Ações de ${monthName(period(1))}` }).click();
        await page.getByRole('button', { name: 'Ver lançamentos' }).click();
        const entry = page.getByRole('dialog').getByRole('row').filter({ hasText: 'Streaming' });
        await expect(entry).toContainText('Prevista');

        // Only a forecast: Despesas keeps the real charges.
        await page.goto(`/expenses?month=${period(1)}`);
        await expect(page.getByRole('region', { name: 'Indicadores de despesas' })).toBeVisible();
        await expect(page.getByText('Streaming')).toHaveCount(0);
    } finally {
        await db.user.delete({ where: { id: ownerId } });
    }
});
