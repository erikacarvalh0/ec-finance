import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('long tables have pages and a choice of rows per page', async ({ context, page }) => {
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
            data: Array.from({ length: 30 }, (_, index) => ({
                userId,
                cardId: card.id,
                description: `Compra ${index + 1}`,
                amountInCents: BigInt(1000),
                paymentMethod: 'CREDIT' as const,
                type: 'VARIABLE' as const,
                date: new Date('2026-12-10T00:00:00.000Z'),
            })),
        });
        await db.income.createMany({
            data: Array.from({ length: 12 }, (_, index) => ({
                userId,
                description: `Entrada ${index + 1}`,
                amountInCents: BigInt(1000),
                type: 'OTHER' as const,
                date: new Date('2026-12-10T00:00:00.000Z'),
            })),
        });

        // How far the top of a table is from the top of the window. It cannot get there when what is below is short.
        const top = (name: string) =>
            page.getByRole('table', { name }).evaluate((table) => {
                const end = document.documentElement.scrollHeight - innerHeight - scrollY < 2;
                const { top: y } = table.getBoundingClientRect();
                // Scrolling stops at whole pixels.
                return y > -1 && (y < 100 || (end && y < innerHeight)) ? 'in view' : `at ${y}`;
            });

        await page.goto(`/cards/${card.id}/invoices/2026-12`);
        const table = page.getByRole('region', { name: 'Compras e parcelas da fatura' });
        await expect(table.getByRole('row')).toHaveCount(26);
        await expect(page.getByText('Exibindo 1–25 de 30 lançamentos')).toBeVisible();
        await page.getByRole('button', { name: 'Próxima' }).click();
        await expect(table.getByRole('row')).toHaveCount(6);
        await expect.poll(() => top('Compras e parcelas da fatura')).toBe('in view');
        await page.getByRole('button', { name: 'Anterior' }).click();
        await expect(table.getByRole('row')).toHaveCount(26);
        await expect.poll(() => top('Compras e parcelas da fatura')).toBe('in view');
        await page.getByRole('combobox', { name: 'Itens por página' }).click();
        await page.getByRole('option', { name: '50' }).click();
        await expect(table.getByRole('row')).toHaveCount(31);
        await expect(page.getByText('Exibindo 1–30 de 30 lançamentos')).toBeVisible();

        // A server list: the size goes to the URL.
        await page.goto('/incomes?month=2026-12');
        await page.getByRole('combobox', { name: 'Itens por página' }).click();
        await page.getByRole('option', { name: '10' }).click();
        await expect(page.getByText('Exibindo 1–10 de 12 entradas')).toBeVisible();
        await page.getByRole('link', { name: 'Próxima' }).click();
        await expect(page.getByText('Exibindo 11–12 de 12 entradas')).toBeVisible();
        expect(new URL(page.url()).searchParams.get('month')).toBe('2026-12');
        await expect.poll(() => top('Histórico de entradas')).toBe('in view');
        await page.getByRole('link', { name: 'Anterior' }).click();
        await expect(page.getByText('Exibindo 1–10 de 12 entradas')).toBeVisible();
        await expect.poll(() => top('Histórico de entradas')).toBe('in view');
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
