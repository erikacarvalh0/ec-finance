import { expect, test } from '@playwright/test';

test('ECDS sign-in button is keyboard accessible', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/sign-in');
    const button = page.getByRole('button', { name: 'Continuar com Google' });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('type', 'submit');
    await expect(button).toBeEnabled();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    expect(errors).toEqual([]);
});
