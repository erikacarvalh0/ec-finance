// @vitest-environment jsdom
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { FinancialSummary } from './financial-summary';
import { FinancialOverview } from './financial-overview';

vi.mock('@erikacarvalho/react/Card', () => ({
    Card: ({ children }: { children: ReactNode }) => <article>{children}</article>,
}));

vi.mock('@erikacarvalho/react/Icons', () => ({
    ArrowUp: () => null,
    ArrowDown: () => null,
    Wallet: () => null,
    Calendar: () => null,
    CreditCard: () => null,
}));

afterEach(cleanup);

it('renders all three recorded metrics', () => {
    render(<FinancialSummary income={10000} expenses={20000} balance={-10000} />);
    expect(screen.getAllByRole('heading')).toHaveLength(3);
    expect(screen.getByText(/-R\$\s*100,00/)).toBeTruthy();
});

it('renders three metrics and review link without overdue count', () => {
    render(<FinancialOverview balance={-10000} fixed={0} overdue={100} />);
    expect(screen.queryByText(/ocorrências? pendentes?/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Revisar pagamentos →' }).getAttribute('href')).toBe('/forecast');
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
        'Saldo do mês',
        'Despesas fixas',
        'Despesas atrasadas',
    ]);
});
