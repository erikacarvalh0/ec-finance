import { expect, test, type Page } from '@playwright/test';
import { overflow } from './support/layout';
import { month, signedInWithData } from './support/rich-account';

/**
 * Zoom and text spacing (#359). At 320px wide, which is a 1280px screen at
 * 400% zoom, nothing needs a sideways scroll (WCAG 1.4.10). With the spacing
 * of WCAG 1.4.12 no text is cut off or spills out of the page.
 */

const SPACING = `
    * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
    p { margin-bottom: 2em !important; }
`;

/** Text that its box cuts off. Boxes that scroll, ellipses and text kept for screen readers (1px) are fine. */
const cutOff = (page: Page) =>
    page.evaluate(() =>
        [...document.body.querySelectorAll<HTMLElement>('*')]
            .filter((element) => {
                if (!element.checkVisibility({ visibilityProperty: true }) || element.clientWidth <= 1) return false;
                const style = getComputedStyle(element);
                const clips = (value: string) => value === 'hidden' || value === 'clip';
                if (!clips(style.overflowX) && !clips(style.overflowY)) return false;
                if (!element.textContent?.trim()) return false;
                return (
                    (clips(style.overflowY) && element.scrollHeight > element.clientHeight + 2) ||
                    (clips(style.overflowX) &&
                        style.textOverflow !== 'ellipsis' &&
                        element.scrollWidth > element.clientWidth + 2)
                );
            })
            .map(
                (element) =>
                    `<${element.tagName.toLowerCase()} class="${element.className}"> ${element.textContent!.trim().slice(0, 40)}`,
            ),
    );

for (const [name, viewport, spacing] of [
    ['at 320px', { width: 320, height: 640 }, false],
    ['with wider text spacing, on a desktop', { width: 1280, height: 800 }, true],
    ['with wider text spacing, on a phone', { width: 390, height: 844 }, true],
] as const)
    test(`every page reads without sideways scrolling ${name}`, async ({ page, context }) => {
        test.slow();
        await page.setViewportSize(viewport);
        const { cardId, investmentId, cleanup } = await signedInWithData(context);
        try {
            for (const path of [
                '/welcome',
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
                    if (spacing) await page.addStyleTag({ content: SPACING });
                    // Open accordions too: what they hold has to fit as well.
                    await page.evaluate(() =>
                        document
                            .querySelectorAll<HTMLInputElement>('main .accordion input:not(:checked)')
                            .forEach((input) => input.click()),
                    );
                    await expect.soft
                        .poll(() => overflow(page), { message: path, timeout: 4000 })
                        .toEqual({ page: 0, elements: [] });
                    if (spacing)
                        await expect.soft.poll(() => cutOff(page), { message: path, timeout: 4000 }).toEqual([]);
                });
        } finally {
            await cleanup();
        }
    });
