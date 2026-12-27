import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the arrow of every select sits inside its field', async ({ context, page }) => {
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
        await db.investment.create({ data: { userId, name: 'Reserva' } });

        for (const width of [1440, 1280, 390]) {
            await page.setViewportSize({ width, height: 900 });
            for (const path of [
                '/expenses?month=2026-12',
                '/incomes',
                '/cards?month=2026-12',
                `/cards/${card.id}/invoices/2026-12`,
                '/investments',
                '/forecast',
                '/reports',
            ]) {
                await page.goto(path);
                await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
                // On phones the fields wait behind the filters button.
                const filters = page.getByRole('button', { name: 'Filtros', exact: true });
                if (width === 390 && (await filters.count())) await filters.click();
                const arrows = page.locator('.input-container .input__btn-select');
                await expect(arrows.first(), `${path} at ${width}px`).toBeVisible();
                // How far each arrow is from the end of its field's line: always 8px inside.
                const gaps = await arrows.evaluateAll((buttons) =>
                    buttons.map((button) => {
                        const field = button.closest('.input-container')!.querySelector('.input')!;
                        return Math.round(field.getBoundingClientRect().right - button.getBoundingClientRect().right);
                    }),
                );
                expect(gaps, `${path} at ${width}px`).toEqual(gaps.map(() => 8));
            }
        }
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
