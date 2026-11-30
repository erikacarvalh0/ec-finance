// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BudgetSummaryCard } from './budget-summary-card';
import { CardTransactionsCard } from './card-transactions-card';
import { FixedExpensesCard } from './fixed-expenses-card';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

afterEach(cleanup);

type BudgetCategories = Parameters<typeof BudgetSummaryCard>[0]['categories'];
type Transactions = Parameters<typeof CardTransactionsCard>[0]['transactions'];
type Fixed = Parameters<typeof FixedExpensesCard>[0]['fixed'];

describe('dashboard cards', () => {
    it('lists budget usage with limit status', () => {
        render(<BudgetSummaryCard categories={[
            { categoryId: 'a', name: 'Mercado', spentInCents: BigInt(12000), limitInCents: BigInt(10000), status: 'OVER_LIMIT' },
            { categoryId: 'b', name: 'Lazer', spentInCents: BigInt(500), limitInCents: null, status: 'NO_BUDGET' },
        ] as unknown as BudgetCategories} />);

        expect(screen.getByText('Mercado').parentElement?.textContent)
            .toBe('Mercado: R$ 120,00 / R$ 100,00 · Acima do limite');
        expect(screen.getByText('Lazer').parentElement?.textContent)
            .toBe('Lazer: R$ 5,00 / Sem limite');
    });

    it('shows the empty budget state', () => {
        render(<BudgetSummaryCard categories={[]} />);

        expect(screen.getByText('Nenhuma categoria cadastrada.')).toBeTruthy();
    });

    it('offers to mark only variable card transactions as fixed', () => {
        render(<CardTransactionsCard transactions={[
            { id: 't1', description: 'Streaming', amountInCents: BigInt(3990), isFixed: true, occurredAt: new Date() },
            { id: 't2', description: 'Livro', amountInCents: BigInt(5000), isFixed: false, occurredAt: new Date() },
        ] as Transactions} />);

        expect(screen.getByText('R$ 39,90')).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Marcar como fixa' })).toHaveLength(1);
    });

    it('labels fixed card transactions', () => {
        render(<FixedExpensesCard fixed={{
            expenses: [{ id: 'e1', description: 'Aluguel', amountInCents: BigInt(150000) }],
            cardTransactions: [{ id: 'c1', description: 'Academia', amountInCents: BigInt(9900) }],
        } as unknown as Fixed} />);

        expect(screen.getByText('Aluguel: R$ 1.500,00')).toBeTruthy();
        expect(screen.getByText('Academia (cartão): R$ 99,00')).toBeTruthy();
    });
});
