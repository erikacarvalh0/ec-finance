// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { summarizeIndicators } from '@/modules/reports/financial-indicators';
import { FinancialIndicators } from '.';

afterEach(cleanup);

const category = (name: string) => ({ id: name, name, color: '#008B88', type: 'EXPENSE' as const });
const show = (...amounts: [string, number][]) =>
    render(
        <FinancialIndicators
            data={{
                income: summarizeIndicators([], 'INCOME'),
                expense: summarizeIndicators(
                    amounts.map(([name, cents]) => ({ amountInCents: BigInt(cents), category: category(name) })),
                    'EXPENSE',
                ),
            }}
        />,
    );
const row = (name: string) => screen.getByText(name).parentElement?.textContent?.replace(/\s/g, ' ');

it('shows a month with a refund', () => {
    show(['Moradia', 10000], ['Lazer', 10000], ['Compras', -2000]);
    expect(screen.queryByText(/Não foi possível/)).toBeNull();
    expect(screen.queryByText('Valores a conferir')).toBeNull();
    expect(row('Moradia')).toContain('R$ 100,00 · 50');
    expect(row('Compras')).toMatch(/-R\$ 20,00 · estorno$/);
});

it('shows a month with refunds only', () => {
    show(['Compras', -2000]);
    expect(row('Compras')).toMatch(/-R\$ 20,00 · estorno$/);
    expect(screen.queryByText(/Nenhuma despesa categorizada/)).toBeNull();
});
