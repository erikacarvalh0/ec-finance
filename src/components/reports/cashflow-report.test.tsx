// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { CashflowBars } from './cashflow-bars';
import { CashflowTable } from './cashflow-table';

afterEach(cleanup);

const months = [
    { period: '2026-10', incomeInCents: BigInt(40000), expenseInCents: BigInt(10000), netInCents: BigInt(30000) },
    { period: '2026-11', incomeInCents: BigInt(0), expenseInCents: BigInt(20000), netInCents: BigInt(-20000) },
];

// Intl separates "R$" from the amount with a non-breaking space.
const normalize = (text: string | null) => text?.replace(/\s/g, ' ');

describe('cashflow report components', () => {
    it('scales bars relative to the largest monthly amount', () => {
        const { container } = render(<CashflowBars months={months} />);
        const bars = [...container.querySelectorAll<HTMLElement>('[title]')]
            .map((bar) => [normalize(bar.title), bar.style.height]);

        expect(bars).toEqual([
            ['Receitas: R$ 400,00', '100%'],
            ['Despesas: R$ 100,00', '25%'],
            ['Receitas: R$ 0,00', '0%'],
            ['Despesas: R$ 200,00', '50%'],
        ]);
        expect(screen.getByText('11')).toBeTruthy();
    });

    it('renders one formatted row per period', () => {
        render(<CashflowTable
            periodLabel="Mês"
            rows={months.map((item) => ({ ...item, label: item.period }))}
        />);

        expect(screen.getByRole('columnheader', { name: 'Mês' })).toBeTruthy();
        const cells = within(screen.getAllByRole('row')[2]).getAllByRole('cell')
            .map((cell) => normalize(cell.textContent));
        expect(cells).toEqual(['2026-11', 'R$ 0,00', 'R$ 200,00', '-R$ 200,00']);
    });
});
