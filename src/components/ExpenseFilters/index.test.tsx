// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ExpenseFilters } from './index';

afterEach(cleanup);

it('preserves active filters and archive view', () => {
    render(<ExpenseFilters archived search="mercado" type="FIXED" paymentMethod="PIX" />);
    const form = screen.getByRole('button', { name: 'Aplicar filtros' }).closest('form')!;
    const data = new FormData(form);
    expect(data.get('view')).toBe('archived');
    expect(data.get('search')).toBe('mercado');
    expect(data.get('type')).toBe('FIXED');
    expect(data.get('paymentMethod')).toBe('PIX');
});

it('renders filters in the requested visual and keyboard order', () => {
    render(<ExpenseFilters archived={false} search="" />);
    const form = screen.getByRole('button', { name: 'Aplicar filtros' }).closest('form')!;
    expect(Array.from(form.querySelectorAll('label')).map(label => label.firstChild?.textContent?.trim())).toEqual([
        'Status', 'Mês', 'Tipo', 'Categoria', 'Forma de pagamento', 'Pesquisar descrição',
    ]);
});
