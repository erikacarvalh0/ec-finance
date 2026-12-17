// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TableFooter } from '.';
import { PagedTable } from './paged-table';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(cleanup);

const noun = ['saldo', 'saldos'] as const;
const rows = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
        id: String(i),
        node: (
            <tr>
                <td>Linha {i + 1}</td>
            </tr>
        ),
    }));

it('shows one page of the rows and the range', () => {
    render(<PagedTable label="Saldos" noun={noun} head={<thead />} rows={rows(12)} />);
    expect(screen.getAllByRole('row')).toHaveLength(10);
    expect(screen.getByText('Exibindo 1–10 de 12 saldos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(screen.getAllByRole('row').map((row) => row.textContent)).toEqual(['Linha 11', 'Linha 12']);
    expect(screen.getByText('Exibindo 11–12 de 12 saldos')).toBeTruthy();
});

it('keeps secondary tables clean while everything fits', () => {
    const { rerender } = render(<PagedTable label="Saldos" noun={noun} head={<thead />} rows={rows(10)} whenNeeded />);
    expect(screen.queryByText(/Exibindo/)).toBeNull();
    rerender(<PagedTable label="Saldos" noun={noun} head={<thead />} rows={rows(11)} whenNeeded />);
    expect(screen.getByText(/Exibindo 1–10 de 11/)).toBeTruthy();
});

it('links to the pages of a server list, keeping its filters', () => {
    render(<TableFooter label="Páginas" noun={noun} total={30} page={1} size={25} url="/incomes?type=OTHER&page=1" />);
    expect(screen.getByRole('link', { name: 'Próxima' }).getAttribute('href')).toBe(
        '/incomes?type=OTHER&page=2&size=25',
    );
});
