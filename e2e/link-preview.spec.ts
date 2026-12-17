import { expect, test } from '@playwright/test';

// What messaging apps read when someone shares a link, without an account.
for (const path of ['/', '/sign-in', '/privacy', '/terms']) {
    test(`a shared link to ${path} has a preview image`, async ({ page, request }) => {
        await page.goto(path);
        const address = await page.locator('meta[property="og:image"]').getAttribute('content');
        const url = new URL(address!); // Throws unless absolute, as the apps require.
        const image = await request.get(url.pathname + url.search);
        expect(image.status()).toBe(200);
        expect(image.headers()['content-type']).toBe('image/png');
        await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    });
}
