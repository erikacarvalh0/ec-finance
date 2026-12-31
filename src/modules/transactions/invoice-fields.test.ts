import { expect, it } from 'vitest';
import { describe as describePurchase, importedInstallment } from './invoice-fields';

it.each([
    ['Sunglass - Parcela 6/10', '6/10'],
    ['Pet Love*Clube Mjevjl5 - Parcela 7/12', '7/12'],
    // Some banks do not print how many there are.
    ['Seguro - Parcela 4', '4'],
    ['Mercado', null],
    ['Parcela 2/3 da mesa', null],
    ['Estorno de "Sunglass - Parcela 6/10"', null],
])('reads the installment of "%s"', (description, expected) => {
    expect(importedInstallment(description)).toBe(expected);
});

it('reads what the import writes', () => {
    expect(importedInstallment(describePurchase('Loja', { number: 3, total: 10 }))).toBe('3/10');
});
