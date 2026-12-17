import { describe, expect, it } from 'vitest';
import { CATEGORY_COLORS, categoryBadgeColors, iconBackgroundFor } from './colors';

describe('iconBackgroundFor', () => {
    it('tints the color towards white, close to the default pairs', () => {
        expect(iconBackgroundFor('#16C6A2')).toBe('#D5F5EE');
        expect(iconBackgroundFor('#929baa')).toBe('#EBEDF0');
        expect(iconBackgroundFor('#000000')).toBe('#D1D1D1');
        expect(iconBackgroundFor('#FFFFFF')).toBe('#FFFFFF');
    });

    it('rejects anything but #RRGGBB', () => {
        for (const color of ['red', '#FFF', '16C6A2', '#16C6A2FF']) expect(() => iconBackgroundFor(color)).toThrow();
    });

    it('offers unique preset colors', () => {
        expect(new Set(CATEGORY_COLORS.map((c) => c.value)).size).toBe(CATEGORY_COLORS.length);
    });
});

describe('categoryBadgeColors', () => {
    it('keeps every preset readable on its tint (WCAG AA)', () => {
        const luminance = (hex: string) =>
            [1, 3, 5]
                .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
                .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
                .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
        for (const { value } of CATEGORY_COLORS) {
            const { background, text } = categoryBadgeColors(value);
            expect(background).toBe(iconBackgroundFor(value));
            const [light, dark] = [luminance(background), luminance(text)].sort((a, b) => b - a);
            expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('keeps a dark color as it is', () => {
        expect(categoryBadgeColors('#1F3A5F').text).toBe('#1F3A5F');
    });
});
