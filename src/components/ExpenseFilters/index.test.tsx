// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ExpenseFilters } from './index';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push }),
}));

afterEach(() => {
    cleanup();
    push.mockClear();
});

it('preserves active filters and archive view', () => {
    render(<ExpenseFilters archived search="mercado" type="FIXED" paymentMethod="PIX" month="2026-11" />);
    const form = screen.getByRole('button', { name: 'Aplicar filtros' }).closest('form')!;
    const data = new FormData(form);
    expect(data.get('view')).toBe('archived');
    expect(data.get('search')).toBe('mercado');
    expect(data.get('type')).toBe('FIXED');
    expect(data.get('paymentMethod')).toBe('PIX');
    expect(data.get('month')).toBe('2026-11');
});

it('renders filters in the requested visual and keyboard order', () => {
    render(<ExpenseFilters archived={false} search="" />);
    const form = screen.getByRole('button', { name: 'Aplicar filtros' }).closest('form')!;
    expect(Array.from(form.querySelectorAll('label')).map((label) => label.firstChild?.textContent?.trim())).toEqual([
        'Status',
        'Mês',
        'Tipo',
        'Categoria',
        'Forma de pagamento',
        'Pesquisar descrição',
    ]);
});

it('updates the month filter without navigating before submission', () => {
    render(<ExpenseFilters archived={false} search="" month="2026-11" />);

    fireEvent.change(screen.getByLabelText('Mês'), {
        target: { value: '2026-10' },
    });

    const form = screen.getByRole('button', { name: 'Aplicar filtros' }).closest('form')!;
    expect(new FormData(form).get('month')).toBe('2026-10');
    expect(screen.getByText('outubro de 2026')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
});
