// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Pagination } from '.';

afterEach(cleanup);

it('renders nothing for a single page', () => {
    const { container } = render(<Pagination label="Paginação" page={1} pages={1} onPageChange={() => {}} />);
    expect(container.innerHTML).toBe('');
});

it('pages with buttons, disabled at the ends', () => {
    const onPageChange = vi.fn();
    const { rerender } = render(<Pagination label="Paginação" page={1} pages={3} onPageChange={onPageChange} />);
    expect(screen.getByRole('navigation', { name: 'Paginação' })).toBeTruthy();
    expect(screen.getByText('Página 1 de 3')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    rerender(<Pagination label="Paginação" page={3} pages={3} onPageChange={onPageChange} />);
    expect((screen.getByRole('button', { name: 'Próxima' }) as HTMLButtonElement).disabled).toBe(true);
});

it('pages with links, and marks the missing end as disabled', () => {
    render(<Pagination label="Paginação" page={2} pages={2} href={(page) => `/incomes?page=${page}`} />);
    expect(screen.getByRole('link', { name: 'Anterior' }).getAttribute('href')).toBe('/incomes?page=1');
    expect(screen.queryByRole('link', { name: 'Próxima' })).toBeNull();
    expect(screen.getByText('Próxima').getAttribute('aria-disabled')).toBe('true');
});
