import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the cards page shows what each card spent beside the list of cards', async ({ context, page }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E Spending', onboardedAt: new Date() } });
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
        // Paid in the month of the due date: the card must still follow the invoice month, like the page.
        for (const [name, cents] of [
            ['Nubank', [128990, 4590]],
            ['Inter', [35000]],
        ] as const) {
            const card = await db.creditCard.create({
                data: {
                    userId,
                    connectionId: connection.id,
                    externalAccountId: randomUUID(),
                    name,
                    closingDay: 26,
                    dueDay: 3,
                    paymentMonth: 'DUE',
                    creditLimitInCents: BigInt(1000000),
                },
            });
            await db.expense.createMany({
                data: cents.map((amount) => ({
                    userId,
                    cardId: card.id,
                    description: 'Compra',
                    amountInCents: BigInt(amount),
                    paymentMethod: 'CREDIT' as const,
                    type: 'VARIABLE' as const,
                    date: new Date('2026-12-10T00:00:00.000Z'),
                })),
            });
        }

        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.goto('/cards?month=2026-12');
        const spending = page.getByRole('region', { name: 'Gastos por cartão' });
        await expect(spending.getByText(/1\.685,80/)).toBeVisible();
        await expect(spending.getByRole('listitem')).toHaveText([/Nubank.*2 lançamentos.*1\.335,80/, /Inter.*350,00/]);

        const side = (await spending.locator('xpath=ancestor::div[contains(@class,"spending")]').boundingBox())!;
        const list = (await page
            .getByRole('heading', { name: 'Meus cartões' })
            .locator('xpath=ancestor::*[contains(@class,"row")]/*[1]')
            .boundingBox())!;
        expect(Math.abs(side.y - list.y)).toBeLessThan(2);
        expect(list.width / side.width).toBeGreaterThan(1.9);
        expect(list.width / side.width).toBeLessThan(2.1);
        const look = (name: string) =>
            page.getByRole('heading', { name }).evaluate((heading) => {
                const panel = heading.closest('[class*="spending"], [class*="row"]')!;
                const card = panel.firstElementChild!;
                return [getComputedStyle(heading).fontSize, getComputedStyle(card).borderRadius];
            });
        expect(await look('Gastos por cartão')).toEqual(await look('Meus cartões'));

        await spending.getByRole('link', { name: 'Nubank' }).click();
        await expect(page).toHaveURL(/\/invoices\/2026-12$/);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
