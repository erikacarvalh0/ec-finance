import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('invoices and budgets show the category as a tag in its color', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({
            data: { id: userId, name: 'E2E Badges', onboardedAt: new Date(), categoriesInitializedAt: new Date() },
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
        const category = await db.category.create({
            data: { userId, name: 'Viagem', color: '#9B5DE5', type: 'EXPENSE' },
        });
        const connection = await db.bankConnection.create({
            data: { userId, provider: 'MANUAL', externalItemId: userId },
        });
        const card = await db.creditCard.create({
            data: {
                userId,
                connectionId: connection.id,
                externalAccountId: userId,
                name: 'Cartão',
                closingDay: 26,
                dueDay: 3,
            },
        });
        await db.expense.createMany({
            data: [category.id, null].map((categoryId) => ({
                userId,
                cardId: card.id,
                categoryId,
                description: categoryId ? 'Passagem' : 'Outra compra',
                amountInCents: BigInt(1000),
                paymentMethod: 'CREDIT' as const,
                type: 'VARIABLE' as const,
                date: new Date('2026-12-10T00:00:00.000Z'),
            })),
        });

        const tinted = (text: string) =>
            page
                .getByRole('table')
                .getByText(text, { exact: true })
                .evaluate((tag) => (tag as HTMLElement).style.backgroundColor);
        await page.goto(`/cards/${card.id}/invoices/2026-12`);
        await expect(page.getByRole('cell', { name: 'Viagem', exact: true })).toBeVisible();
        expect(await tinted('Viagem')).toMatch(/^rgb/);
        expect(await tinted('Sem categoria')).toBe('');

        await page.goto('/budgets?period=2026-12');
        await expect(page.getByRole('cell', { name: 'Viagem', exact: true })).toBeVisible();
        expect(await tinted('Viagem')).toMatch(/^rgb/);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
