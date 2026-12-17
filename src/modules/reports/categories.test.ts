import { describe, expect, it } from 'vitest';
import { sumCategorySpending, summarizeCategorySpending } from './categories';

describe('category spending breakdown', () => {
    it('sorts categories by spending and calculates exact shares', () => {
        const result = summarizeCategorySpending([
            { categoryId: 'home', name: 'Casa', spentInCents: BigInt(20000) },
            { categoryId: 'food', name: 'Mercado', spentInCents: BigInt(50000) },
            { categoryId: 'empty', name: 'Lazer', spentInCents: BigInt(0) },
        ]);

        expect(result.totalInCents).toBe(BigInt(70000));
        expect(result.categories.map((item) => item.categoryId)).toEqual(['food', 'home']);
        expect(result.categories.map((item) => item.percentage)).toEqual([71, 29]);
    });

    it('returns a zero total and no bars when categories have no spending', () => {
        expect(summarizeCategorySpending([{ categoryId: 'a', name: 'Casa', spentInCents: BigInt(0) }])).toEqual({
            totalInCents: BigInt(0),
            categories: [],
        });
    });

    it('does not allow negative recorded spending to distort percentage charts', () => {
        const result = summarizeCategorySpending([
            { categoryId: 'a', name: 'Casa', spentInCents: BigInt(-100) },
            { categoryId: 'b', name: 'Mercado', spentInCents: BigInt(300) },
        ]);
        expect(result.totalInCents).toBe(BigInt(300));
        expect(result.categories).toEqual([
            { categoryId: 'b', name: 'Mercado', spentInCents: BigInt(300), percentage: 100 },
        ]);
    });
});

describe('category spending over a period', () => {
    const c = (n: number) => BigInt(n);
    const categories = [
        { id: 'home', name: 'Casa' },
        { id: 'food', name: 'Mercado' },
        { id: 'fun', name: 'Lazer' },
    ];

    it('adds every month of the period, and leaves uncategorized expenses out of the categories', () => {
        const result = sumCategorySpending(
            [
                {
                    expenseTotalInCents: c(9000),
                    expenses: [
                        { categoryId: 'home', effectiveAmountInCents: c(6000) },
                        { categoryId: null, effectiveAmountInCents: c(3000) },
                    ],
                },
                {
                    expenseTotalInCents: c(8500),
                    expenses: [
                        { categoryId: 'home', effectiveAmountInCents: c(6000) },
                        { categoryId: 'food', effectiveAmountInCents: c(2500) },
                    ],
                },
            ],
            categories,
        );
        expect(result.expenseInCents).toBe(c(17500));
        expect(result.categories).toEqual([
            { categoryId: 'home', name: 'Casa', spentInCents: c(12000) },
            { categoryId: 'food', name: 'Mercado', spentInCents: c(2500) },
            { categoryId: 'fun', name: 'Lazer', spentInCents: c(0) },
        ]);
        expect(summarizeCategorySpending(result.categories).totalInCents).toBe(c(14500));
    });

    it('counts a cancelled expense as zero, like the month total', () => {
        const result = sumCategorySpending(
            [{ expenseTotalInCents: c(0), expenses: [{ categoryId: 'fun', effectiveAmountInCents: c(0) }] }],
            categories,
        );
        expect(result.expenseInCents).toBe(c(0));
        expect(result.categories.find((row) => row.categoryId === 'fun')?.spentInCents).toBe(c(0));
    });
});
