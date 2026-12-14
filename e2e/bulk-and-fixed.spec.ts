import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test as base } from '@playwright/test';

// Keep fixture writes on the same disposable database as playwright.config.ts.
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

const test = base.extend<{
    seed: { prisma: PrismaClient; userId: string; cardId: string; expenseIds: string[]; importedId: string };
}>({
    seed: async ({ context }, use) => {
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
            await prisma.category.create({ data: { userId, name: 'Mercado' } });
            const date = new Date('2020-01-05T00:00:00Z');
            const expenses = await Promise.all(
                ['Feira', 'Padaria', 'Cinema'].map((description, index) =>
                    prisma.expense.create({
                        data: {
                            userId,
                            description,
                            amountInCents: BigInt(1000 * (index + 1)),
                            paymentMethod: 'PIX',
                            type: 'VARIABLE',
                            date,
                        },
                    }),
                ),
            );
            const connection = await prisma.bankConnection.create({
                data: { userId, provider: 'MANUAL', externalItemId: userId },
            });
            const card = await prisma.creditCard.create({
                data: {
                    userId,
                    connectionId: connection.id,
                    externalAccountId: userId,
                    name: 'E2E fixed card',
                    closingDay: 10,
                    dueDay: 20,
                },
            });
            const netflix = await prisma.expense.create({
                data: {
                    userId,
                    cardId: card.id,
                    source: 'IMPORTED',
                    externalId: 'netflix',
                    description: 'Netflix',
                    amountInCents: BigInt(5590),
                    paymentMethod: 'CREDIT',
                    type: 'VARIABLE',
                    date: new Date('2020-01-05T12:00:00Z'),
                },
            });

            await use({
                prisma,
                userId,
                cardId: card.id,
                expenseIds: expenses.map((expense) => expense.id),
                importedId: netflix.id,
            });
        } finally {
            await prisma.expense.deleteMany({ where: { userId } });
            await prisma.user.deleteMany({ where: { id: userId } });
            await prisma.$disconnect();
        }
    },
});

test('reclassifies several expenses of the month at once', async ({ page, seed }) => {
    await page.goto('/expenses?month=2020-01');

    await page.getByText('Reclassificar várias despesas').click();
    const form = page.getByRole('region', { name: 'Reclassificação em massa' });
    await form.getByLabel('Feira').check();
    await form.getByLabel('Padaria').check();
    const scrollBefore = await page.evaluate(() => document.documentElement.scrollHeight);
    await form.getByRole('combobox', { name: 'Nova categoria' }).click();
    // The list floats over the page: opening it does not make the page longer (sidebar stays put).
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(scrollBefore);
    await page.getByRole('option', { name: 'Mercado' }).click();
    await form.getByRole('button', { name: 'Alterar 2 despesas' }).click();
    await expect(page.getByText('2 despesas atualizadas.')).toBeVisible();

    const saved = await seed.prisma.expense.findMany({
        where: { userId: seed.userId, source: 'MANUAL' },
        select: { description: true, category: { select: { name: true } } },
        orderBy: { description: 'asc' },
    });
    expect(saved.map((expense) => [expense.description, expense.category?.name ?? null])).toEqual([
        ['Cinema', null],
        ['Feira', 'Mercado'],
        ['Padaria', 'Mercado'],
    ]);
});

test('marks an imported card purchase as a fixed expense from the invoice', async ({ page, seed }) => {
    await page.goto(`/cards/${seed.cardId}/invoices/2020-01`);

    const row = page.getByRole('row').filter({ hasText: 'Netflix' });
    await row.getByRole('button', { name: 'Ações de Netflix' }).click();
    await page.getByRole('button', { name: 'Marcar como despesa fixa' }).click();

    await expect(row.getByRole('cell', { name: 'Sim', exact: true })).toBeVisible();
    const netflix = await seed.prisma.expense.findUniqueOrThrow({ where: { id: seed.importedId } });
    expect(netflix.type).toBe('FIXED');

    // And back: the same menu takes the mark off.
    await row.getByRole('button', { name: 'Ações de Netflix' }).click();
    await page.getByRole('button', { name: 'Desmarcar como fixa' }).click();
    await expect(row.getByRole('cell', { name: 'Não', exact: true })).toBeVisible();
    expect((await seed.prisma.expense.findUniqueOrThrow({ where: { id: seed.importedId } })).type).toBe('VARIABLE');
});
