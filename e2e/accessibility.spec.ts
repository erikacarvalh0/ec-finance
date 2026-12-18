import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { month, signedInWithData } from './support/rich-account';

/**
 * WCAG 2.2 A and AA rules that axe can check, on every page and the main
 * dialogs, with an account that has something everywhere (#359). Axe finds
 * about a third of the problems: keyboard use and screen readers are checked
 * by hand.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** What axe finds: one line per rule and element. */
async function violations(page: Page, include?: string) {
    // Colors mid-transition (a label, a button) are not the ones that stay; endless ones (a spinner) are skipped.
    await page.evaluate(() =>
        Promise.all(
            document
                .getAnimations()
                .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
                .map((animation) => animation.finished.catch(() => undefined)),
        ),
    );
    let builder = new AxeBuilder({ page }).withTags(TAGS);
    if (include) builder = builder.include(include);
    const { violations } = await builder.analyze();
    return violations.flatMap((violation) =>
        violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')} (${node.html.slice(0, 80)})`),
    );
}

test('public pages pass axe', async ({ page }) => {
    for (const path of ['/welcome', '/sign-in', '/privacy', '/terms']) {
        await page.goto(path);
        await expect(page.getByRole('heading').first()).toBeVisible();
        expect.soft(await violations(page), path).toEqual([]);
    }
});

test('every signed-in page and the main dialogs pass axe', async ({ page, context }) => {
    test.slow();
    const { cardId, investmentId, cleanup } = await signedInWithData(context);
    const button = (name: string) => page.getByRole('main').getByRole('button', { name, exact: true }).first();
    const menu = async (item: string) => {
        await page
            .getByRole('main')
            .getByRole('button', { name: /^Ações de/ })
            .first()
            .click();
        await page.getByRole('button', { name: item, exact: true }).last().click();
    };
    const invoice = `/cards/${cardId}/invoices/${month}`;
    try {
        for (const path of [
            '/',
            `/expenses?month=${month}`,
            `/incomes?month=${month}`,
            '/investments',
            `/investments/${investmentId}`,
            '/forecast',
            '/cards',
            invoice,
            `/budgets?month=${month}`,
            '/goals',
            '/reports',
            '/settings',
            '/page-that-does-not-exist',
        ])
            await test.step(path, async () => {
                await page.goto(path);
                await expect(page.getByRole('heading').first()).toBeVisible();
                expect.soft(await violations(page), path).toEqual([]);
            });

        for (const [name, path, open] of [
            ['Nova despesa', '/expenses', () => button('Nova despesa').click()],
            ['Detalhes da despesa', '/expenses', () => menu('Ver detalhes')],
            ['Editar despesa', '/expenses', () => menu('Editar despesa')],
            ['Nova entrada', '/incomes', () => button('Nova entrada').click()],
            ['Editar recebimento', '/incomes', () => menu('Editar recebimento')],
            ['Novo cartão', '/cards', () => button('Novo cartão').click()],
            ['Importar fatura', invoice, () => button('Importar fatura').click()],
            ['Registrar pagamento', invoice, () => button('Registrar pagamento').click()],
            ['Definir orçamento', '/budgets', () => button('Definir orçamento').click()],
            ['Nova meta', '/goals', () => button('Nova meta').click()],
            ['Detalhes da meta', '/goals', () => menu('Ver detalhes')],
            ['Ligar investimentos', '/goals', () => menu('Ligar investimentos')],
            ['Novo investimento', '/investments', () => button('Novo investimento').click()],
            ['Editar premissas', '/investments', () => button('Editar premissas').click()],
            ['Simular cenário', '/forecast', () => button('Simular cenário').click()],
            ['Lançamentos do mês', '/forecast', () => menu('Ver lançamentos')],
            ['Nova categoria', '/settings', () => button('Nova categoria').click()],
            ['Excluir conta', '/settings', () => button('Excluir conta').click()],
        ] as const)
            await test.step(name, async () => {
                await page.goto(path);
                await open();
                const dialog = page.locator('dialog[open]').last();
                await expect(dialog).toBeVisible();
                // After the opening animation: axe reads colors mid-fade otherwise.
                await dialog.evaluate((element) =>
                    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
                );
                expect.soft(await violations(page, 'dialog[open]'), name).toEqual([]);
            });

        await test.step('row menu', async () => {
            await page.goto('/expenses');
            await page
                .getByRole('main')
                .getByRole('button', { name: /^Ações de/ })
                .first()
                .click();
            await expect(page.getByRole('button', { name: 'Ver detalhes', exact: true })).toBeVisible();
            expect.soft(await violations(page), 'row menu').toEqual([]);
        });
    } finally {
        await cleanup();
    }
});

test('every page has its own title, ordered headings and named tables', async ({ page, context }) => {
    test.slow();
    const { cardId, investmentId, cleanup } = await signedInWithData(context);
    const titles: string[] = [];
    try {
        for (const path of [
            '/',
            `/expenses?month=${month}`,
            `/incomes?month=${month}`,
            '/investments',
            `/investments/${investmentId}`,
            '/forecast',
            '/cards',
            `/cards/${cardId}/invoices/${month}`,
            `/budgets?month=${month}`,
            '/goals',
            '/reports',
            '/settings',
            '/page-that-does-not-exist',
        ])
            await test.step(path, async () => {
                await page.goto(path);
                await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
                await expect.soft(page, path).toHaveTitle(/^.+ \| Finance$/);
                titles.push(await page.title());
                const found = await page.evaluate(() => {
                    const levels = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
                        .filter((heading) => heading.checkVisibility() && !heading.closest('dialog'))
                        .map((heading) => Number(heading.tagName[1]));
                    return {
                        skippedLevels: levels.filter((level, index) => index > 0 && level > levels[index - 1] + 1),
                        unnamedTables: [...document.querySelectorAll('table')].filter(
                            (table) =>
                                !table.getAttribute('aria-label') &&
                                !table.caption &&
                                // The ECDS Table takes no name: the group around it has it.
                                !table.closest('[role="group"][aria-label]'),
                        ).length,
                        headersWithoutScope: document.querySelectorAll('thead th:not([scope])').length,
                    };
                });
                expect.soft(found, path).toEqual({ skippedLevels: [], unnamedTables: 0, headersWithoutScope: 0 });
            });
        expect(new Set(titles).size, titles.join(', ')).toBe(titles.length);
    } finally {
        await cleanup();
    }
});
