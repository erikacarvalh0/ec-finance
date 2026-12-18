import { expect, test, type Page } from '@playwright/test';
import { month, signedInWithData } from './support/rich-account';

/**
 * What a screen reader hears after an action, and less motion for those who
 * ask for it (#359). Every result goes to the one shared `role="status"`
 * region, so it is read wherever focus is (WCAG 4.1.3).
 */

const announced = (page: Page, text: string) =>
    expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(1);

async function fromMenu(page: Page, row: number, item: string) {
    await page
        .getByRole('main')
        .getByRole('button', { name: /^Ações de/ })
        .nth(row)
        .click();
    await page.getByRole('button', { name: item, exact: true }).last().click();
}

test('archiving and saving a card are announced', async ({ page, context }) => {
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto(`/expenses?month=${month}`);
        await fromMenu(page, 1, 'Arquivar despesa');
        await page.locator('dialog[open]').getByRole('button', { name: 'Confirmar' }).click();
        await announced(page, 'Despesa arquivada.');

        await page.goto(`/incomes?month=${month}`);
        await fromMenu(page, 1, 'Arquivar entrada');
        const confirm = page.locator('dialog[open]').getByRole('button', { name: 'Confirmar' });
        if (await confirm.isVisible()) await confirm.click();
        await announced(page, 'Entrada arquivada.');

        await page.goto('/cards');
        await fromMenu(page, 0, 'Editar cartão');
        await page
            .locator('dialog[open]')
            .getByRole('button', { name: /salvar/i })
            .last()
            .click();
        await announced(page, 'Cartão salvo.');
    } finally {
        await cleanup();
    }
});

test('with reduced motion, dialogs appear at once and the page does not scroll smoothly', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto(`/expenses?month=${month}`);
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
        await page.getByRole('main').getByRole('button', { name: 'Nova despesa', exact: true }).click();
        const dialog = page.locator('dialog[open]');
        await expect(dialog).toBeVisible();
        const longest = await dialog.evaluate((element) =>
            Math.max(
                0,
                ...element
                    .getAnimations({ subtree: true })
                    .map((animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0)),
            ),
        );
        expect(longest).toBeLessThan(5);
    } finally {
        await cleanup();
    }
});
