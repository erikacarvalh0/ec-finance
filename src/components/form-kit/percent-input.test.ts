import { describe, expect, it } from 'vitest';
import { maskPercentInput, parsePercentInput } from './percent-input';

describe('maskPercentInput', () => {
    it('keeps digits and one decimal comma', () => {
        expect(maskPercentInput('12.5')).toBe('12,5');
        expect(maskPercentInput('1a2,3,4%')).toBe('12,34');
        expect(maskPercentInput('abc')).toBe('');
    });

    it('keeps a leading minus only when allowed', () => {
        expect(maskPercentInput('-3,5')).toBe('3,5');
        expect(maskPercentInput('-3,5', true)).toBe('-3,5');
    });

    it('reads the number back from the field text', () => {
        expect(parsePercentInput('12,5%')).toBe(12.5);
        expect(parsePercentInput('-7%')).toBe(-7);
        expect(parsePercentInput('')).toBeUndefined();
    });
});
