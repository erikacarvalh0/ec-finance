// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CardSpending } from './card-spending';

afterEach(cleanup);

const row = (name: string, cents: number, count = 2) => ({ id: name, name, total: BigInt(cents), count });
const text = (element: Element | null) => element?.textContent?.replace(/\s/g, ' ');

describe('CardSpending', () => {
    it('totals the invoices and lists the cards from the largest, linked to their invoice', () => {
        const { container } = render(
            <CardSpending month="2026-12" rows={[row('Inter', 5000, 1), row('Nubank', 120000)]} />,
        );
        expect(text(container)).toContain('R$ 1.250,00');
        expect(text(container)).toContain('2 cartões');
        expect(screen.getAllByRole('listitem').map(text)).toEqual([
            'Nubank2 lançamentosR$ 1.200,00',
            'Inter1 lançamentoR$ 50,00',
        ]);
        expect(screen.getByRole('link', { name: 'Nubank' }).getAttribute('href')).toBe(
            '/cards/Nubank/invoices/2026-12',
        );
    });

    it('shows five cards and says how many are left', () => {
        render(<CardSpending month="2026-12" rows={['a', 'b', 'c', 'd', 'e', 'f'].map((name) => row(name, 100))} />);
        expect(screen.getAllByRole('listitem')).toHaveLength(5);
        expect(screen.getByText('Mais 1 cartão na tabela de faturas.')).toBeTruthy();
    });

    it('explains an empty month', () => {
        render(<CardSpending month="2026-12" rows={[]} />);
        expect(screen.getByText('Nenhum gasto no cartão neste mês.')).toBeTruthy();
    });
});
