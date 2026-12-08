import { expect, test } from '@playwright/test';

test.describe('anonymous authentication boundary', () => {
    test('shows the sign-in page without exposing financial records', async ({ page }) => {
        await page.goto('/sign-in');
        await expect(page.getByRole('heading', { name: 'Acesse sua conta' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Continuar com Google' })).toBeVisible();
        await expect(page.getByText('Suas contas bancárias ainda não estão conectadas.')).toBeVisible();
    });

    test('redirects unauthenticated users away from private expenses', async ({ page }) => {
        await page.goto('/expenses');
        await expect(page).toHaveURL(/\/sign-in(?:\?|$)/);
        await expect(page.getByRole('heading', { name: 'Acesse sua conta' })).toBeVisible();
    });

    test('redirects unauthenticated users away from the dashboard', async ({ page }) => {
        await page.goto('/');
        await expect(page).toHaveURL(/\/sign-in(?:\?|$)/);
        await expect(page.getByRole('heading', { name: 'Acesse sua conta' })).toBeVisible();
    });
});
