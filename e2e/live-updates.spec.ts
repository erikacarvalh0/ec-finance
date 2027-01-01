import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test, type Page } from '@playwright/test';

/** Records the app's own requests (Server Actions, RSC refreshes, API calls) after a point in time. */
function trackRequests(page: Page) {
    const seen: Array<{ method: string; url: string; action: boolean; rsc: boolean }> = [];
    page.on('request', (request) => {
        const headers = request.headers();
        const url = new URL(request.url());
        if (url.host !== '127.0.0.1:3100' || url.pathname.startsWith('/_next/static')) return;
        seen.push({
            method: request.method(),
            url: url.pathname,
            action: 'next-action' in headers,
            // Menu links prefetch their pages when the browser is idle: not a refresh of this one.
            rsc: headers.rsc === '1' && !('next-action' in headers) && !('next-router-prefetch' in headers),
        });
    });
    return seen;
}

const datasourceUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

test('a new expense shows up in the list without reloading the page', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'Live updates' } });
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
        await page.goto('/expenses');
        let reloads = 0;
        page.on('load', () => {
            reloads += 1;
        });

        await page.getByRole('button', { name: /nova despesa/i }).click();
        const requests = trackRequests(page);
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Descrição').fill('Mercado ao vivo');
        await dialog.getByLabel('Valor', { exact: true }).fill('123,45');
        await dialog.getByRole('button', { name: 'Salvar' }).click();

        await expect(dialog).toHaveCount(0);
        await expect(page.getByRole('row').filter({ hasText: 'Mercado ao vivo' })).toBeVisible();
        await expect(page.getByText('R$ 123,45').first()).toBeVisible();
        expect(reloads).toBe(0);
        // One round trip: the Server Action response already carries the refreshed page.
        expect(requests.filter((request) => request.action)).toHaveLength(1);
        expect(requests.filter((request) => request.url.startsWith('/api/expenses'))).toHaveLength(0);
        expect(requests.filter((request) => request.rsc)).toHaveLength(0);
    } finally {
        await db.session.deleteMany({ where: { userId } });
        await db.expense.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});

test('a new income shows up in the list without reloading the page', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'Live updates' } });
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
        await page.goto('/incomes?month=2026-11');
        let reloads = 0;
        page.on('load', () => {
            reloads += 1;
        });

        await page.getByRole('button', { name: /nova entrada/i }).click();
        const requests = trackRequests(page);
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Descrição').fill('Freela ao vivo');
        await dialog.getByLabel(/Valor/).fill('50000');
        await dialog.getByLabel('Data', { exact: true }).fill('15/11/2026');
        await dialog.getByRole('combobox', { name: 'Tipo' }).click();
        await page.getByRole('option', { name: 'Eventual' }).click();
        await dialog.getByRole('combobox', { name: 'Categoria' }).click();
        await page.getByRole('option', { name: 'Freelance' }).click();
        await dialog.getByRole('button', { name: 'Salvar entrada' }).click();

        await expect(dialog).toHaveCount(0);
        await expect(page.getByRole('row').filter({ hasText: 'Freela ao vivo' })).toBeVisible();
        expect(reloads).toBe(0);
        expect(requests.filter((request) => request.action)).toHaveLength(1);
        expect(requests.filter((request) => request.rsc)).toHaveLength(0);
    } finally {
        await db.session.deleteMany({ where: { userId } });
        await db.income.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
