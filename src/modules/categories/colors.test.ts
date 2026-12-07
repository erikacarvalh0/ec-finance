import { describe, expect, it } from 'vitest';
import { CATEGORY_COLORS, iconBackgroundFor } from './colors';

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
