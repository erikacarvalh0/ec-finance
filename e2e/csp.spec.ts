import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test, type Page } from '@playwright/test';

// Collects CSP violations in the page, from the first script on.
async function recordViolations(page: Page) {
    await page.addInitScript(() => {
        const store = window as unknown as { cspViolations: string[] };
        store.cspViolations = [];
        document.addEventListener('securitypolicyviolation', (event) => {
            store.cspViolations.push(`${event.effectiveDirective} ${event.blockedURI || '(inline)'}`);
        });
    });
}
const violations = (page: Page) =>
    page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations);

async function expectCleanPage(page: Page, path: string) {
    const response = await page.goto(path);
    const policy = response?.headers()['content-security-policy'] ?? '';
    expect(policy, path).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    // Hydrated: the page's scripts ran under the policy.
    await expect
        .poll(() =>
            page.evaluate(() =>
                [...document.querySelectorAll('body *')].some((el) =>
                    Object.keys(el).some((k) => k.startsWith('__react')),
                ),
            ),
        )
        .toBe(true);
    await page.waitForLoadState('networkidle');
    expect(await violations(page), path).toEqual([]);
}

test('every page loads and hydrates under the enforced CSP', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'E2E CSP' } });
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
            data: { userId, provider: 'manual', externalItemId: randomUUID() },
        });
        const card = await db.creditCard.create({
            data: {
                userId,
                connectionId: connection.id,
                externalAccountId: `manual:${randomUUID()}`,
                name: 'Cartão CSP',
                closingDay: 3,
                dueDay: 10,
            },
        });
        await recordViolations(page);
        for (const path of [
            '/',
            '/expenses',
            '/incomes',
            '/investments',
            '/forecast',
            '/cards',
            `/cards/${card.id}/invoices/2026-12`,
            '/budgets',
            '/goals',
            '/reports',
            '/settings',
            '/welcome',
            '/privacy',
            '/terms',
            '/pagina-que-nao-existe',
            '/cards/cartao-inexistente/invoices/2026-12',
        ]) {
            await expectCleanPage(page, path);
        }
        await page.goto('/pagina-que-nao-existe');
        await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
        // Signed in, the app's menu stays.
        await expect(page.locator('.header__menu-link', { hasText: 'Despesas' })).toBeVisible();
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});

test('Google sign-in can leave for accounts.google.com under the CSP', async ({ page }) => {
    await recordViolations(page);
    await expectCleanPage(page, '/sign-in');
    let google = '';
    await page.route('https://accounts.google.com/**', (route) => {
        google = route.request().url();
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Google</p>' });
    });
    await page.getByRole('button', { name: 'Continuar com Google' }).click();
    await expect.poll(() => google).toContain('https://accounts.google.com/');
});
