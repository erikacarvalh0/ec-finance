import { describe, expect, it } from 'vitest';
import { distributionColor, INVESTMENT_TYPES, investmentTypeColor } from './types';

describe('investment colors', () => {
    it('gives a type the same color in the chart, whatever its position, and in the table', () => {
        for (const { name } of INVESTMENT_TYPES) {
            expect(distributionColor('types', name, 0)).toBe(investmentTypeColor(name));
            expect(distributionColor('types', name, 3)).toBe(investmentTypeColor(name));
        }
        expect(investmentTypeColor(null)).toBeUndefined();
        expect(distributionColor('types', 'Não informado', 0)).toBe('#929BAA');
    });
    it('tells six institutions apart', () => {
        const colors = Array.from({ length: 6 }, (_, i) => distributionColor('institutions', 'Banco ' + i, i));
        expect(new Set(colors).size).toBe(6);
    });
});
