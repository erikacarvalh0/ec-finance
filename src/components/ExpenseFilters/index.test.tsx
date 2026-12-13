// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { pickMonth } from '@/test/month';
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
    const form = document.querySelector('form')!;
    const data = new FormData(form);
    expect(data.get('view')).toBe('archived');
    expect(data.get('search')).toBe('mercado');
    expect(data.get('type')).toBe('FIXED');
    expect(data.get('paymentMethod')).toBe('PIX');
    expect(data.get('month')).toBe('2026-11');
});

it('renders filters in the requested visual and keyboard order', () => {
    render(<ExpenseFilters archived={false} search="" />);
    const form = document.querySelector('form')!;
    // A field is a <label> wrapper, or a MonthField (a group whose first child is its label).
    const fields = form.querySelectorAll(':scope label, :scope [data-month-field]');
    expect(Array.from(fields).map((field) => field.firstChild?.textContent?.trim())).toEqual([
        'Status',
        'Mês',
        'Tipo',
        'Categoria',
        'Forma de pagamento',
        'Pesquisar descrição',
    ]);
});

it('applies the filters as soon as a value changes, with no apply button', async () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit').mockImplementation(() => {});
    render(<ExpenseFilters archived={false} search="" month="2026-11" />);
    expect(screen.queryByRole('button', { name: 'Aplicar filtros' })).toBeNull();

    pickMonth('Mês', '2026-10');

    expect(new FormData(document.querySelector('form')!).get('month')).toBe('2026-10');
    expect(screen.getByText('outubro de 2026')).toBeTruthy();
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(push).not.toHaveBeenCalled();
    submit.mockRestore();
});
