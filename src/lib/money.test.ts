import { describe, expect, it } from 'vitest';
import {
    centsToReaisInput,
    formatCurrency,
    formatReaisInput,
    maskReaisInput,
    parseReaisToCents,
    reaisInputToCents,
    parseCents,
} from './money';

describe('parseReaisToCents', () => {
    it.each([
        ['150', BigInt(15000)],
        ['150,5', BigInt(15050)],
        ['150.50', BigInt(15050)],
        [' 0,01 ', BigInt(1)],
        ['0', BigInt(0)],
        ['90071992547409931', BigInt('9007199254740993100')],
        ['1.000,00', BigInt(100000)],
        ['12.345.678,9', BigInt(1234567890)],
    ])('parses %j', (input, expected) => {
        expect(parseReaisToCents(input)).toBe(expected);
    });

    it.each(['', '  ', 'abc', '1,234', '1.000', '1.00,00', '10.000.0,00', '-5', '10,', ',50', '1e3'])(
        'rejects %j',
        (input) => {
            expect(parseReaisToCents(input)).toBeNull();
        },
    );
});

describe('reaisInputToCents', () => {
    const messages = { invalid: 'Valor inválido.', notPositive: 'Maior que zero.' };

    it('returns cents as a decimal string', () => {
        expect(reaisInputToCents('29,50', messages)).toBe('2950');
    });

    it('throws the invalid message for malformed input', () => {
        expect(() => reaisInputToCents('abc', messages)).toThrow('Valor inválido.');
    });

    it('throws the positive message only when requested', () => {
        expect(() => reaisInputToCents('0', messages)).toThrow('Maior que zero.');
        expect(reaisInputToCents('0', { invalid: 'Valor inválido.' })).toBe('0');
    });
});

describe('centsToReaisInput', () => {
    it.each([
        ['9900', '99.00'],
        [BigInt(105), '1.05'],
        ['7', '0.07'],
        ['-150', '-1.50'],
        ['9007199254740993100', '90071992547409931.00'],
    ])('formats %s as %s', (cents, expected) => {
        expect(centsToReaisInput(cents)).toBe(expected);
    });
});

describe('formatReaisInput', () => {
    it.each([
        ['0', '0,00'],
        ['7', '0,07'],
        ['123456', '1.234,56'],
        ['-150', '-1,50'],
        ['100000000', '1.000.000,00'],
    ])('formats %s as %s', (cents, expected) => {
        expect(formatReaisInput(cents)).toBe(expected);
    });
});

describe('maskReaisInput', () => {
    it.each([
        ['', ''],
        ['1', '0,01'],
        ['12', '0,12'],
        ['1234', '12,34'],
        ['15.000,005', '150.000,05'],
        ['R$ 1.500,00', '1.500,00'],
        ['abc', ''],
    ])('masks %j as %j', (typed, expected) => {
        expect(maskReaisInput(typed)).toBe(expected);
    });

    it('produces text the parser reads back', () => {
        expect(parseReaisToCents(maskReaisInput('123456'))).toBe(BigInt(123456));
    });
});

describe('formatCurrency', () => {
    it.each([
        ['0', 'R$\u00a00,00'],
        ['123456', 'R$\u00a01.234,56'],
        ['90071992547409931', 'R$\u00a0900.719.925.474.099,31'],
        ['-90071992547409931', '-R$\u00a0900.719.925.474.099,31'],
        ['-1', '-R$\u00a00,01'],
    ])('formats %s bigint cents without rounding', (cents, expected) => {
        expect(formatCurrency(BigInt(cents))).toBe(expected);
    });

    it('formats number cents', () => {
        expect(formatCurrency(123456)).toBe('R$\u00a01.234,56');
        expect(formatCurrency(-50)).toBe('-R$\u00a00,50');
    });
});

describe('money fields with the currency', () => {
    it('reads back the "R$ " the money fields show', () => {
        expect(parseReaisToCents('R$ 1.234,56')).toBe(BigInt(123456));
        expect(parseReaisToCents('R$ 12,50')).toBe(BigInt(1250));
        expect(parseReaisToCents('R$ ')).toBeNull();
    });
});

describe('parseCents', () => {
    it('accepts what the database holds and refuses anything beyond it', () => {
        expect(parseCents('9223372036854775807')).toBe(BigInt('9223372036854775807'));
        expect(parseCents('-9223372036854775808')).toBe(BigInt('-9223372036854775808'));
        expect(() => parseCents('9223372036854775808')).toThrow('Amount exceeds the supported range');
        expect(() => parseCents('-9223372036854775809', 'Out of range')).toThrow('Out of range');
    });
});
