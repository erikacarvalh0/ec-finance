// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { pickMonth } from '@/test/month';
import { ExportControls, ReportControls } from './controls';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
    cleanup();
    push.mockClear();
});

const categories = [{ id: 'mercado', name: 'Mercado' }];
const setMonth = pickMonth;

describe('ReportControls', () => {
    function setup(props: Partial<Parameters<typeof ReportControls>[0]> = {}) {
        render(
            <ReportControls
                from="2026-01"
                to="2026-12"
                category=""
                categories={categories}
                invalid={false}
                {...props}
            />,
        );
        return userEvent.setup();
    }

    it('applies the range and the category as soon as they change', async () => {
        const user = setup();
        expect(screen.queryByRole('button', { name: 'Aplicar filtros' })).toBeNull();
        setMonth('Mês inicial', '2026-06');
        await waitFor(() => expect(push).toHaveBeenLastCalledWith('/reports?from=2026-06&to=2026-12&category='));

        await chooseOption(user, screen.getByRole('combobox', { name: 'Categoria' }), 'Mercado');
        await waitFor(() => expect(push).toHaveBeenLastCalledWith('/reports?from=2026-06&to=2026-12&category=mercado'));
    });

    it.each([
        ['an inverted range', '2027-01'],
        ['more than 12 months', '2025-01'],
    ])('rejects %s without navigating', async (_label, from) => {
        setup();
        setMonth('Mês inicial', from);

        await waitFor(() =>
            expect(screen.getByRole('alert').textContent).toBe(
                'Informe os dois meses em ordem cronológica, com intervalo máximo de 12 meses.',
            ),
        );
        expect(screen.getByRole('button', { name: 'Mês inicial' }).getAttribute('aria-describedby')).toBe(
            'report-range-error',
        );
        expect(push).not.toHaveBeenCalled();
    });

    it('rejects a missing month without navigating', async () => {
        const user = setup({ from: '' });
        await chooseOption(user, screen.getByRole('combobox', { name: 'Categoria' }), 'Mercado');
        await waitFor(() =>
            expect(screen.getByRole('alert').textContent).toBe(
                'Informe os dois meses em ordem cronológica, com intervalo máximo de 12 meses.',
            ),
        );
        expect(push).not.toHaveBeenCalled();
    });

    it('explains when the URL period was invalid and the default is shown', () => {
        setup({ invalid: true });
        expect(screen.getByRole('alert').textContent).toBe('Período inválido. Exibindo o período padrão.');
        expect(screen.queryByRole('status')).toBeNull();
    });
});

describe('ExportControls', () => {
    it('links the monthly CSV with the category filter', () => {
        render(<ExportControls kind="monthly" initial="2026-12" category="mercado" />);
        const link = screen.getByRole('link', { name: 'Exportar CSV mensal — 2026-12' });
        expect(link.getAttribute('href')).toBe('/api/reports/cashflow?period=2026-12&category=mercado');
        expect(screen.getByText('Com o filtro de categoria aplicado.')).toBeTruthy();
    });

    it('links the annual CSV and follows the typed year', () => {
        render(<ExportControls kind="annual" initial="2026" />);
        expect(screen.getByText('Todas as categorias.')).toBeTruthy();
        fireEvent.change(screen.getByLabelText('Ano do CSV'), { target: { value: '2025' } });
        expect(screen.getByRole('link', { name: 'Exportar CSV anual — 2025' }).getAttribute('href')).toBe(
            '/api/reports/annual?year=2025',
        );
    });

    it('hides the link for an invalid period', () => {
        render(<ExportControls kind="annual" initial="2026" />);
        fireEvent.change(screen.getByLabelText('Ano do CSV'), { target: { value: '26' } });
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.getByText('Informe um período válido.')).toBeTruthy();
    });
});
