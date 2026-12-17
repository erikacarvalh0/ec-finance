// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ExpenseTable } from './index';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock('@erikacarvalho/react/Table', () => ({
    Table: ({ data, children }: { data: Record<string, ReactNode>[]; children: ReactNode }) => (
        <table>
            <thead>
                <tr>{children}</tr>
            </thead>
            <tbody>
                {data.map((row, index) => (
                    <tr key={index}>
                        {Object.values(row).map((cell, column) => (
                            <td key={column}>{cell}</td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    ),
}));

afterEach(cleanup);

it('renders an empty state', () => {
    render(<ExpenseTable rows={[]} />);
    expect(screen.getByText('Nenhuma despesa registrada.')).toBeTruthy();
});

it('renders expense data and row actions without exposing the identifier', () => {
    render(
        <ExpenseTable
            rows={[
                {
                    id: 'internal-id',
                    date: '18/11/2026',
                    purchaseDate: '18/11/2026',
                    description: 'Mercado',
                    category: 'Alimentação',
                    paymentMethod: 'Pix',
                    installments: '—',
                    amount: 'R$ 50,00',
                    status: 'Pendente',
                    actions: <button>Detalhes</button>,
                },
            ]}
        />,
    );
    expect(screen.getByText('Mercado')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Detalhes' })).toBeTruthy();
    expect(screen.queryByText('internal-id')).toBeNull();
});

it.each([1, 25, 26])('shows history pagination only when needed (%s rows)', (count) => {
    const rows = Array.from({ length: count }, (_, index) => ({
        id: String(index),
        date: '18/11/2026',
        purchaseDate: '18/11/2026',
        description: 'Despesa ' + index,
        category: 'Outros',
        paymentMethod: 'Pix',
        installments: '1/1',
        amount: 'R$ 50,00',
        status: 'Pendente',
        actions: null,
    }));
    render(<ExpenseTable rows={rows} />);
    expect(
        screen.getByText(`Exibindo 1–${Math.min(count, 25)} de ${count} ${count === 1 ? 'despesa' : 'despesas'}`),
    ).toBeTruthy();
    if (count <= 25) {
        expect(screen.queryByRole('navigation', { name: 'Paginação de despesas' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Próxima' })).toBeNull();
    } else {
        expect(screen.getByText('Página 1 de 2')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
        expect(screen.getByText('Página 2 de 2')).toBeTruthy();
        expect(screen.getByText('Despesa 25')).toBeTruthy();
    }
});
