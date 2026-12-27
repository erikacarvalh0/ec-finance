import { expect, test } from '@playwright/test';

const PRIVATE_PAGES = [
    '/settings',
    '/budgets',
    '/cards',
    '/expenses',
    '/forecast',
    '/goals',
    '/incomes',
    '/investments',
    '/reports',
];

test('private pages send anonymous visitors to the sign-in page', async ({ page }) => {
    for (const path of PRIVATE_PAGES) {
        await test.step(path, async () => {
            await page.goto(path);
            // Soft: one open page does not hide the others.
            await expect.soft(page, path).toHaveURL(/\/sign-in(?:\?|$)/);
            await expect.soft(page.getByRole('heading', { name: 'Acesse sua conta' }), path).toBeVisible();
        });
    }
});
