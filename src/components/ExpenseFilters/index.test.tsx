// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { pickMonth } from '@/test/month';
import { afterEach, expect, it, vi } from 'vitest';
import { ExpenseFilters } from './index';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push }),
}));

const november = { option: '' as const, from: '2026-11', to: '2026-11' };

afterEach(() => {
    cleanup();
    push.mockClear();
});

it('preserves active filters and archive view', () => {
    render(<ExpenseFilters archived search="mercado" type="FIXED" paymentMethod="PIX" range={november} />);
    const form = document.querySelector('form')!;
    const data = new FormData(form);
    expect(data.get('view')).toBe('archived');
    expect(data.get('search')).toBe('mercado');
    expect(data.get('type')).toBe('FIXED');
    expect(data.get('paymentMethod')).toBe('PIX');
    expect(data.get('month')).toBe('2026-11');
});

it('renders filters in the requested visual and keyboard order', () => {
    render(<ExpenseFilters archived={false} search="" range={november} />);
    const form = document.querySelector('form')!;
    // A field is a <label> wrapper, or a MonthField (a group whose first child is its label).
    const fields = form.querySelectorAll(':scope label, :scope [data-month-field]');
    expect(Array.from(fields).map((field) => field.firstChild?.textContent?.trim())).toEqual([
        'Status',
        'Período',
        'Mês',
        'Tipo',
        'Categoria',
        'Forma de pagamento',
        'Pesquisar descrição',
    ]);
});

it('applies the filters as soon as a value changes, with no apply button', async () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit').mockImplementation(() => {});
    render(<ExpenseFilters archived={false} search="" range={november} />);
    expect(screen.queryByRole('button', { name: 'Aplicar filtros' })).toBeNull();

    pickMonth('Mês', '2026-10');

    expect(new FormData(document.querySelector('form')!).get('month')).toBe('2026-10');
    expect(screen.getByText('outubro de 2026')).toBeTruthy();
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(push).not.toHaveBeenCalled();
    submit.mockRestore();
});

it('does not apply a custom period out of order, and says why', () => {
    render(<ExpenseFilters archived={false} search="" range={{ option: 'custom', from: '2026-06', to: '2026-08' }} />);
    const form = document.querySelector('form')!;
    const applies = () => fireEvent.submit(form);
    // jsdom does not navigate; what matters is whether the form was stopped.
    const stop = (event: Event) => event.preventDefault();
    expect(screen.queryByRole('alert')).toBeNull();
    pickMonth('Até', '2026-05');
    expect(screen.getByRole('alert').textContent).toBe('O mês inicial precisa vir antes do final.');
    expect(applies()).toBe(false);
    pickMonth('Até', '2026-07');
    expect(screen.queryByRole('alert')).toBeNull();
    const data = new FormData(form);
    expect([data.get('period'), data.get('from'), data.get('to'), data.get('month')]).toEqual([
        'custom',
        '2026-06',
        '2026-07',
        null,
    ]);
    let stopped = true;
    window.addEventListener('submit', (event) => ((stopped = event.defaultPrevented), stop(event)), { once: true });
    applies();
    expect(stopped).toBe(false);
});
