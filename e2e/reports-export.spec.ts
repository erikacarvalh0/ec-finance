import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

test('exports "Dados do período" as a Portuguese CSV that matches the table', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'E2E Reports export' } });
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
    try {
        await db.expense.create({
            data: {
                userId,
                description: 'Aluguel E2E',
                amountInCents: BigInt(123456),
                date: new Date(),
                type: 'VARIABLE',
                paymentMethod: 'PIX',
            },
        });
        await page.goto('/reports');
        const card = page.locator('article').filter({ has: page.getByRole('heading', { name: /^Dados do período/ }) });
        await expect(card.getByRole('heading', { name: 'Dados do período — todas as categorias' })).toBeVisible();
        await expect(card.locator('tfoot')).toContainText('R$ 1.234,56');

        const [download] = await Promise.all([
            page.waitForEvent('download'),
            card.getByRole('button', { name: 'Exportar CSV dos dados do período' }).click(),
        ]);
        expect(download.suggestedFilename()).toMatch(/^relatorio-\d{4}-\d{2}-a-\d{4}-\d{2}\.csv$/);
        const lines = (await readFile(await download.path(), 'utf8')).replace(/^﻿/, '').split('\r\n');
        expect(lines[0]).toBe('Mês;Entradas;Despesas;Resultado');
        expect(lines).toContain('Total;R$ 0,00;R$ 1.234,56;-R$ 1.234,56');
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
