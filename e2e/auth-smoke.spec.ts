import { expect, test } from '@playwright/test';

test.describe('anonymous authentication boundary', () => {
    test('shows the sign-in page without exposing financial records', async ({ page }) => {
        await page.goto('/sign-in');
        await expect(page.getByRole('heading', { name: 'Acesse sua conta' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Continuar com Google' })).toBeVisible();
        await expect(page.getByText('Acompanhe suas finanças mês a mês e alcance os seus objetivos.')).toBeVisible();
    });

    test('an unknown address offers the sign-in page when signed out', async ({ page }) => {
        await page.goto('/pagina-que-nao-existe');
        await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
        await expect(page.locator('.header__menu-link')).toHaveCount(0);
        await page.getByRole('link', { name: 'Ir para login' }).click();
        await expect(page.getByRole('heading', { name: 'Acesse sua conta' })).toBeVisible();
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
