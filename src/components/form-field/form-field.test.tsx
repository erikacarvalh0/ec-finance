// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilterBar, FormField } from '.';
import { MonthField } from './month-field';

afterEach(cleanup);

describe('FormField', () => {
    it('labels its control and shows hint and error', () => {
        render(
            <FormField label="Valor" hint="Em reais" error="Obrigatório">
                <input name="amount" />
            </FormField>,
        );
        expect(screen.getByLabelText(/Valor/)).toHaveProperty('name', 'amount');
        expect(screen.getByText('Em reais')).toBeTruthy();
        expect(screen.getByRole('alert').textContent).toBe('Obrigatório');
    });
});

describe('FilterBar', () => {
    it('renders fields then actions inside one form', () => {
        const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
        render(
            <FilterBar aria-label="Filtros" onSubmit={onSubmit} actions={<button type="submit">Aplicar</button>}>
                <input aria-label="Busca" />
            </FilterBar>,
        );
        const form = screen.getByRole('form', { name: 'Filtros' });
        expect(form.contains(screen.getByLabelText('Busca'))).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
        expect(onSubmit).toHaveBeenCalledOnce();
    });

    it('opens and closes the fields, naming the filters in use', () => {
        render(
            <FilterBar summary={['dezembro de 2026', undefined, 'Pendente']}>
                <input aria-label="Busca" />
            </FilterBar>,
        );
        const button = screen.getByRole('button', { name: 'Filtros' });
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(screen.getByText('dezembro de 2026 · Pendente')).toBeTruthy();
        fireEvent.click(button);
        expect(button.getAttribute('aria-expanded')).toBe('true');
    });

    it('has no button when it is not collapsible', () => {
        render(
            <FilterBar collapsible={false}>
                <input aria-label="Busca" />
            </FilterBar>,
        );
        expect(screen.queryByRole('button', { name: 'Filtros' })).toBeNull();
    });
});

describe('MonthField', () => {
    it('shows the month in Portuguese and submits it under its name', () => {
        render(
            <form aria-label="f">
                <MonthField label="Competência" name="period" defaultValue="2026-12" />
            </form>,
        );
        expect(screen.getByText('dezembro de 2026')).toBeTruthy();
        const form = screen.getByRole('form') as HTMLFormElement;
        expect(new FormData(form).get('period')).toBe('2026-12');
    });

    it('picks a month in Portuguese, changes year and clears', () => {
        render(<MonthField defaultValue="2026-12" emptyLabel="Todos" />);
        fireEvent.click(screen.getByRole('button', { name: 'Mês' }));
        expect(screen.getByRole('dialog', { name: 'Escolher mês' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'dezembro de 2026' }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: 'Próximo ano' }));
        fireEvent.click(screen.getByRole('button', { name: 'janeiro de 2027' }));
        expect(screen.getByText('janeiro de 2027')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Mês' }));
        fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
        expect(screen.getByText('Todos')).toBeTruthy();
    });

    it('reports changes and follows the value when controlled', () => {
        const onChange = vi.fn();
        const { rerender } = render(<MonthField value="2026-12" onChange={onChange} />);
        fireEvent.click(screen.getByRole('button', { name: 'Mês' }));
        fireEvent.click(screen.getByRole('button', { name: 'fevereiro de 2026' }));
        expect(onChange).toHaveBeenCalledWith('2026-02');
        expect(screen.getByText('dezembro de 2026')).toBeTruthy();
        rerender(<MonthField value="2027-02" onChange={onChange} />);
        expect(screen.getByText('fevereiro de 2027')).toBeTruthy();
    });

    it('marks the field invalid', () => {
        render(<MonthField value="" invalid describedBy="err" />);
        const field = screen.getByRole('button', { name: 'Mês' });
        expect(field.hasAttribute('data-invalid')).toBe(true);
        expect(field.getAttribute('aria-describedby')).toBe('err');
    });
});
