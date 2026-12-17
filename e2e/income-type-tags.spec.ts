import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('the incomes table shows the type as a colored tag', async ({ context, page }) => {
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
        const tinted = (text: string) =>
            page
                .getByRole('table')
                .getByText(text, { exact: true })
                .evaluate((tag) => (tag as HTMLElement).style.backgroundColor);
        await db.income.createMany({
            data: (['RECURRING', 'OTHER'] as const).map((type) => ({
                userId,
                type,
                description: 'Entrada ' + type,
                amountInCents: BigInt(1000),
                date: new Date('2026-12-10T00:00:00.000Z'),
            })),
        });
        await page.goto('/incomes?month=2026-12');
        await expect(page.getByRole('cell', { name: 'Recorrente', exact: true })).toBeVisible();
        const types = [await tinted('Recorrente'), await tinted('Eventual')];
        expect(types).toEqual([expect.stringMatching(/^rgb/), expect.stringMatching(/^rgb/)]);
        expect(types[0]).not.toBe(types[1]);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
