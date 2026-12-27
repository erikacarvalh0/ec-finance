import { expect, test, type Page } from '@playwright/test';
import { month, signedInWithData } from './support/rich-account';

/**
 * Keyboard use (#359): the first Tab offers a way past the menu, every stop
 * shows where focus is and is not hidden (WCAG 2.4.7, 2.4.11), and focus is
 * never lost to the page after saving, closing or archiving (2.4.3).
 */

/** The focused element, in words. */
const focused = (page: Page) =>
    page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body) return 'BODY';
        const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().replace(/\s+/g, ' ');
        return `${element.tagName.toLowerCase()} "${name.slice(0, 60)}"`;
    });

/** Tabs through the whole page; returns each stop that shows no focus or is covered. */
async function tabThrough(page: Page) {
    // Smooth scrolling would leave a stop mid-way when it is checked; transitions, mid-change.
    await page.addStyleTag({
        content:
            'html { scroll-behavior: auto !important } * { transition: none !important; caret-color: transparent !important }',
    });
    const problems: string[] = [];
    const seen = new Set<string>();
    for (let stop = 0; stop < 200; stop++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
            const element = document.activeElement as HTMLElement | null;
            if (!element || element === document.body) return null;
            const box = element.getBoundingClientRect();
            let cover = '';
            for (const [fx, fy] of [
                [0.5, 0.5],
                [0.1, 0.1],
                [0.9, 0.9],
            ]) {
                const x = box.left + box.width * fx;
                const y = box.top + box.height * fy;
                if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
                const top = document.elementFromPoint(x, y);
                const label =
                    element instanceof HTMLInputElement && [...(element.labels ?? [])].some((l) => l.contains(top));
                if (top && !element.contains(top) && !top.contains(element) && !label)
                    cover = `${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}`;
            }
            const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().replace(/\s+/g, ' ');
            return {
                key: `${element.tagName.toLowerCase()} "${name.slice(0, 60)}"`,
                cover,
                outside: box.bottom <= 0 || box.top >= innerHeight || box.width === 0,
                clip: { x: box.left - 6, y: box.top - 6, width: box.width + 12, height: box.height + 12 },
            };
        });
        // Past the last control focus leaves the page.
        if (!info || seen.has(info.key)) break;
        seen.add(info.key);
        if (info.cover) problems.push(`covered by ${info.cover}: ${info.key}`);
        if (info.outside) {
            problems.push(`outside the screen: ${info.key}`);
            continue;
        }
        const size = page.viewportSize()!;
        const x = Math.max(0, info.clip.x);
        const y = Math.max(0, info.clip.y);
        const clip = {
            x,
            y,
            width: Math.min(info.clip.width, size.width - x),
            height: Math.min(info.clip.height, size.height - y),
        };
        if (clip.width < 3 || clip.height < 3) continue;
        // Focused and then not: the two pictures must differ.
        const on = await page.screenshot({ clip });
        await page.evaluate(() => {
            const element = document.activeElement as HTMLElement & { __kept?: boolean };
            (window as unknown as { __focused: HTMLElement }).__focused = element;
            element.blur();
        });
        const off = await page.screenshot({ clip });
        await page.evaluate(() => (window as unknown as { __focused: HTMLElement }).__focused.focus());
        if (on.equals(off)) problems.push(`no visible focus: ${info.key}`);
    }
    expect(seen.size, 'stops').toBeGreaterThan(3);
    return problems;
}

test('the first Tab offers to skip the menu', async ({ page, context }) => {
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto('/');
        // While it says "Carregando…" the page has no control to go to.
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.keyboard.press('Tab');
        const skip = page.getByRole('link', { name: 'Pular para o conteúdo' });
        await expect(skip).toBeFocused();
        await expect(skip).toBeInViewport();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('main')).toBeFocused();
        await page.keyboard.press('Tab');
        // The next stop is in the page, not the menu.
        await expect(page.locator('#conteudo :focus')).toHaveCount(1);
    } finally {
        await cleanup();
    }
});

for (const [size, viewport] of [
    ['desktop', { width: 1280, height: 800 }],
    ['phone', { width: 390, height: 844 }],
] as const)
    test(`every stop of the keyboard shows focus and is not hidden, on a ${size}`, async ({ page, context }) => {
        test.slow();
        await page.setViewportSize(viewport);
        const { cardId, investmentId, cleanup } = await signedInWithData(context);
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
            ])
                await test.step(path, async () => {
                    await page.goto(path);
                    await expect(page.getByRole('heading').first()).toBeVisible();
                    expect.soft(await tabThrough(page), path).toEqual([]);
                });
        } finally {
            await cleanup();
        }
    });

test('focus is not lost after saving, closing or archiving from a row', async ({ page, context }) => {
    const { cleanup } = await signedInWithData(context);
    const main = page.getByRole('main');
    const actions = () => main.getByRole('button', { name: /^Ações de/ }).nth(1);
    const choose = async (item: string) => {
        await actions().focus();
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: item, exact: true }).last().focus();
        await page.keyboard.press('Enter');
        // The dialog puts focus on its first field as it opens: let it finish, as a person would.
        const dialog = page.locator('dialog[open]');
        await dialog.evaluate((element) =>
            Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
        );
        await expect(dialog.locator(':focus')).toHaveCount(1);
    };
    try {
        for (const [path, edit, archive] of [
            ['/expenses', 'Editar despesa', 'Arquivar despesa'],
            ['/incomes', 'Editar entrada', 'Arquivar entrada'],
        ] as const)
            await test.step(path, async () => {
                await page.goto(`${path}?month=${month}`);
                const row = await actions().getAttribute('aria-label');
                const next = await main
                    .getByRole('button', { name: /^Ações de/ })
                    .nth(2)
                    .getAttribute('aria-label');

                await choose(edit);
                await page.keyboard.press('Escape');
                await expect.poll(() => focused(page)).toBe(`button "${row}"`);

                await choose(edit);
                await page
                    .locator('dialog[open]')
                    .getByRole('button', { name: /salvar/i })
                    .last()
                    .focus();
                await page.keyboard.press('Enter');
                await expect(page.locator('dialog[open]')).toHaveCount(0);
                await expect.poll(() => focused(page)).toBe(`button "${row}"`);

                await choose(archive);
                await page.locator('dialog[open]').getByRole('button', { name: 'Confirmar' }).focus();
                await page.keyboard.press('Enter');
                await expect(main.getByRole('button', { name: row!, exact: true })).toHaveCount(0);
                // The same control of the row that took its place.
                await expect.poll(() => focused(page)).toBe(`button "${next}"`);
            });
    } finally {
        await cleanup();
    }
});
