import { expect, test } from '@playwright/test';
import { signedInWithData } from './support/rich-account';

test('"Exportar PDF" prints the report with a letterhead, without the menu, filters and buttons', async ({
    page,
    context,
}) => {
    const { cleanup } = await signedInWithData(context);
    try {
        await page.addInitScript(() => {
            window.print = () => document.documentElement.setAttribute('data-printed', document.title);
        });
        await page.goto('/reports');
        const letterhead = page.getByRole('heading', { name: 'Relatório financeiro', exact: true });
        await expect(letterhead).toBeHidden();
        await page.getByRole('button', { name: 'Exportar PDF' }).click();
        await expect(page.locator('html')).toHaveAttribute(
            'data-printed',
            /^Relatório financeiro \d{4}-\d{2} a \d{4}-\d{2} - Finance$/,
        );

        // An A4 page less its margins, in CSS pixels.
        await page.setViewportSize({ width: 703, height: 1017 });
        await page.emulateMedia({ media: 'print' });
        await expect(letterhead).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect(page.getByRole('navigation')).toHaveCount(0);
        await expect(page.getByRole('button')).toHaveCount(0);
        for (const name of ['Dados do período', 'Comparativo anual']) {
            await expect(page.getByRole('table', { name })).toBeVisible();
        }
        await expect(page.getByRole('heading', { name: 'Despesas por categoria' })).toBeVisible();

        // Paper does not scroll: whatever is wider than the page would be lost.
        const cutOff = await page.evaluate(() =>
            [...document.querySelectorAll('main *')]
                .filter((element) => element.getClientRects().length > 0)
                .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
                .map((element) => `${element.tagName}.${element.getAttribute('class')}`),
        );
        expect(cutOff).toEqual([]);
    } finally {
        await cleanup();
    }
});
