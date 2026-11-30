// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BudgetCategoryCard } from './budget-category-card';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

afterEach(cleanup);

type Category = Parameters<typeof BudgetCategoryCard>[0]['category'];

function category(overrides: Partial<Category>): Category {
    return {
        categoryId: 'food',
        name: 'Mercado',
        spentInCents: BigInt(12000),
        limitInCents: BigInt(10000),
        remainingInCents: BigInt(-2000),
        percentage: 120,
        status: 'OVER_LIMIT',
        rolloverApplied: false,
        ...overrides,
    } as Category;
}

const text = (pattern: RegExp) => screen.getByText((_, element) => (
    element?.tagName === 'P' && pattern.test(element.textContent?.replace(/\s/g, ' ') ?? '')
));

describe('budget category card', () => {
    it('shows how much is over the limit and the carryover simulation', () => {
        render(<BudgetCategoryCard
            category={category({})}
            previous={category({ spentInCents: BigInt(7000), remainingInCents: BigInt(3000), status: 'ON_TRACK' })}
            period="2026-11"
        />);

        expect(screen.getByText('Orçamento ultrapassado')).toBeTruthy();
        expect(text(/^Acima do limite: R\$ 20,00$/)).toBeTruthy();
        expect(text(/^Saldo com sobra do mês anterior \(simulação\): /)).toBeTruthy();
        expect(screen.getByText('120% utilizado')).toBeTruthy();
    });

    it('shows only spending and the limit form without a budget', () => {
        render(<BudgetCategoryCard
            category={category({ limitInCents: null, remainingInCents: null, percentage: null, status: 'NO_BUDGET' })}
            period="2026-11"
        />);

        expect(screen.getByText('Sem orçamento')).toBeTruthy();
        expect(screen.queryByText(/utilizado/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Salvar limite' })).toBeTruthy();
    });
});
