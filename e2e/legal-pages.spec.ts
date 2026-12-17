import { expect, test } from '@playwright/test';

test('the privacy policy and the terms open from the sign-in page, without an account', async ({ page }) => {
    for (const [link, path] of [
        ['Termos de uso', '/terms'],
        ['Política de privacidade', '/privacy'],
    ]) {
        await page.goto('/sign-in');
        await page.getByRole('link', { name: link }).click();
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible();
        await page.getByRole('link', { name: 'Voltar para o Finance' }).click();
        await expect(page).toHaveURL(/:3100\/$/);
        await expect(page.getByRole('heading', { level: 1, name: /Saiba quanto sobra no mês/ })).toBeVisible();
    }
});
