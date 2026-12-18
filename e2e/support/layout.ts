import type { Page } from '@playwright/test';

/**
 * What sticks out of the screen: the page's own sideways scroll, and elements
 * past the right edge that no container of their own scrolls or clips.
 */
export async function overflow(page: Page) {
    return page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        const contained = (element: Element) => {
            for (let at = element.parentElement; at && at !== document.body; at = at.parentElement)
                if (getComputedStyle(at).overflowX !== 'visible')
                    return at.getBoundingClientRect().right <= clientWidth + 1;
            return false;
        };
        const outside = [...document.body.querySelectorAll('*')].filter((element) => {
            const box = element.getBoundingClientRect();
            return (
                box.width > 1 &&
                box.height > 1 &&
                box.right > clientWidth + 1 &&
                box.left < clientWidth &&
                element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
                !contained(element)
            );
        });
        return {
            page: Math.max(0, scrollWidth - clientWidth),
            elements: outside
                .slice(0, 5)
                .map(
                    (element) =>
                        `<${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}"> until ${Math.round(element.getBoundingClientRect().right)}px: ${(element.textContent ?? '').trim().slice(0, 40)}`,
                ),
        };
    });
}
