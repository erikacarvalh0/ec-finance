// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ExpenseTable } from './index';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@erikacarvalho/design-system/Table', () => ({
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

// jsdom has no scrolling.
Element.prototype.scrollIntoView = vi.fn();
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
                    countedInCents: '1000',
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

it.each([10, 25, 26])('shows history pagination only when needed (%s rows)', (count) => {
    const rows = Array.from({ length: count }, (_, index) => ({
        id: String(index),
        date: '18/11/2026',
        purchaseDate: '18/11/2026',
        description: 'Despesa ' + index,
        category: 'Outros',
        paymentMethod: 'Pix',
        installments: '1/1',
        amount: 'R$ 50,00',
        countedInCents: '1000',
        status: 'Pendente',
        actions: null,
    }));
    render(<ExpenseTable rows={rows} />);
    expect(screen.queryAllByText(/^Exibindo/)).toHaveLength(count > 10 ? 1 : 0);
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

describe('bulk payment', () => {
    const row = {
        date: '03/12/2026',
        purchaseDate: '27/10/2026',
        category: 'Outros',
        installments: '1/1',
        amount: 'R$ 50,00',
        countedInCents: '1000',
        status: 'Pendente',
        month: '2026-12',
        state: 'PENDING',
        actions: null,
    };
    const purchase = (id: string, cardId: string, period: string) => ({
        ...row,
        id,
        sourceId: id,
        description: 'Compra ' + id,
        paymentMethod: 'Crédito',
        settleable: false,
        invoice: { cardId, period },
    });
    const pix = { ...row, id: 'pix', sourceId: 'pix', description: 'Feira', paymentMethod: 'Pix', settleable: true };
    const cards = [
        { id: 'c1', name: 'Nubank' },
        { id: 'c2', name: 'Porto' },
    ];
    const selectAll = () => fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todas as linhas' }));
    const payButton = () => screen.queryByRole('button', { name: 'Marcar como pagas' }) as HTMLButtonElement | null;

    it('leads pending card purchases to their invoices, each listed once', () => {
        const rows = [purchase('a', 'c1', '2026-11'), purchase('b', 'c1', '2026-11'), purchase('c', 'c2', '2026-12')];
        render(<ExpenseTable rows={rows} categories={[]} cards={cards} />);
        selectAll();
        expect(screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
            ['Nubank · novembro de 2026', '/cards/c1/invoices/2026-11'],
            ['Porto · dezembro de 2026', '/cards/c2/invoices/2026-12'],
        ]);
        expect(payButton()).toBeNull();
        expect(screen.queryByText(/Nenhuma/)).toBeNull();
    });

    it('still pays the other expenses, and says the card purchases are left out', () => {
        render(<ExpenseTable rows={[purchase('a', 'c1', '2026-11'), pix]} categories={[]} cards={cards} />);
        selectAll();
        expect(payButton()?.disabled).toBe(false);
        expect(screen.getByRole('link', { name: 'Nubank · novembro de 2026' })).toBeTruthy();
    });

    it('says so when nothing checked is pending', () => {
        const paid = { ...purchase('a', 'c1', '2026-11'), state: 'SETTLED', status: 'Paga' };
        render(<ExpenseTable rows={[paid]} categories={[]} cards={cards} />);
        selectAll();
        expect(payButton()?.disabled).toBe(true);
        expect(screen.getByText('Nenhuma das linhas selecionadas está pendente.')).toBeTruthy();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('totals every page of the table, and leaves canceled rows out', () => {
        const rows = Array.from({ length: 30 }, (_, i) => ({ ...pix, id: 'e' + i }));
        const canceled = { ...pix, id: 'gym', state: 'CANCELED', status: 'Cancelada', countedInCents: '0' };
        render(<ExpenseTable rows={[...rows, canceled]} />);
        const total = () => screen.getByRole('group', { name: 'Total da tabela' }).textContent?.replace(/\s/g, ' ');
        const text = 'Total de 30 despesas (todas as páginas)1 cancelada não entra na somaR$ 300,00';
        expect(total()).toBe(text);
        fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
        expect(total()).toBe(text);

        cleanup();
        render(<ExpenseTable rows={[pix]} />);
        expect(total()).toBe('Total de 1 despesaR$ 10,00');
    });
});
