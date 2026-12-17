// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProjectionAssumptions } from '@/modules/investments/projection-assumptions';
import { ProjectionEditor, type ProjectionItem } from './Editor';

const saved: ProjectionAssumptions = {
    initialBalanceInCents: '100000',
    referenceDate: '2026-11-30',
    expectedRate: 10,
    periodicity: 'ANNUAL',
    rateKind: 'FIXED',
    maturityDate: null,
    reinvestmentAnnualRate: null,
    costsAndTaxes: 'GROSS',
    flows: [{ date: '2027-01-10', type: 'DEPOSIT', amountInCents: '25050' }],
};
const items: ProjectionItem[] = [
    { id: 'inv-1', name: 'CDB', assumptions: { BASE: saved } },
    { id: 'inv-2', name: 'Tesouro', assumptions: {}, latest: { amountInCents: '61234', recordedAt: '2026-11-15' } },
];

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function renderEditor(onSaved = vi.fn()) {
    render(<ProjectionEditor items={items} today="2026-12-07" onClose={vi.fn()} onSaved={onSaved} />);
    return onSaved;
}
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar premissas' }));
const balance = () => screen.getByLabelText(/^Saldo na referência/) as HTMLInputElement;
const sentBody = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(fetch.mock.calls[0][1].body);

describe('ProjectionEditor', () => {
    it('opens in the app dialog and prefills saved assumptions in reais', () => {
        renderEditor();
        expect(screen.getByRole('dialog', { name: 'Editar premissas' })).toBeTruthy();
        expect(balance().value).toMatch(/^(R\$ )?1\.000,00$/);
        expect((screen.getByLabelText('Taxa esperada (%)') as HTMLInputElement).value).toBe('10%');
        expect((screen.getByLabelText(/^Valor/) as HTMLInputElement).value).toMatch(/^(R\$ )?250,50$/);
    });

    it('starts a new investment from its latest recorded balance', async () => {
        const user = userEvent.setup();
        renderEditor();
        await user.click(screen.getByRole('combobox', { name: 'Investimento' }));
        await user.click(screen.getByRole('option', { name: 'Tesouro' }));
        expect(balance().value).toMatch(/^(R\$ )?612,34$/);
        expect(screen.getByText('Último saldo registrado.')).toBeTruthy();
    });

    it('sends amounts typed in reais as cents', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue({ ok: true, status: 200, json: async () => ({ assumptions: saved }) });
        vi.stubGlobal('fetch', fetchMock);
        renderEditor();
        fireEvent.change(balance(), { target: { value: '1500,75' } });
        submit();
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        const body = sentBody(fetchMock);
        expect(body.scenario).toBe('BASE');
        expect(body.assumptions).toMatchObject({
            initialBalanceInCents: '150075',
            flows: [{ date: '2027-01-10', type: 'DEPOSIT', amountInCents: '25050' }],
        });
    });

    it('takes only numbers in the percentage fields', async () => {
        const user = userEvent.setup();
        renderEditor();
        const rate = screen.getByLabelText('Taxa esperada (%)') as HTMLInputElement;
        await user.clear(rate);
        await user.type(rate, 'a1b2.5%');
        expect(rate.value).toBe('12,5%');
        await user.keyboard('{Backspace}');
        expect(rate.value).toBe('12,%');
        await user.keyboard('{Backspace}{Backspace}{Backspace}');
        expect(rate.value).toBe('');
        await user.keyboard('-7');
        expect(rate.value).toBe('-7%');
    });

    it('explains an invalid value in its own field and holds the save', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const user = userEvent.setup();
        renderEditor();
        const rate = screen.getByLabelText('Taxa esperada (%)');
        await user.clear(rate);
        await user.tab();
        expect(rate.closest('.input-container')?.textContent).toMatch(/Campo obrigat/);
        await user.type(rate, '-100');
        expect(rate.closest('.input-container')?.textContent).toContain('maior que -100');
        const save = screen.getByRole('button', { name: 'Salvar premissas' }) as HTMLButtonElement;
        await waitFor(() => expect(save.disabled).toBe(true));
        submit();
        expect(fetchMock).not.toHaveBeenCalled();
        await user.clear(rate);
        await user.type(rate, '5');
        await waitFor(() => expect(save.disabled).toBe(false));
    });

    it('explains dates that do not follow the reference in their own fields', async () => {
        const user = userEvent.setup();
        renderEditor();
        await user.type(screen.getByLabelText('Vencimento'), '01/11/2026');
        expect(screen.getByText('O vencimento não pode ser anterior à data de referência.')).toBeTruthy();
        const flow = screen.getByRole('group', { name: 'Movimentação 1' });
        const date = within(flow).getByLabelText('Data');
        await user.clear(date);
        await user.type(date, '30/11/2026');
        expect(within(flow).getByText('Informe uma data depois da referência.')).toBeTruthy();
    });

    it('names the fields in the validation issues returned by the API', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: false,
                status: 400,
                json: async () => ({
                    error: 'Premissas inválidas',
                    issues: [
                        { path: ['expectedRate'], message: 'Too small', code: 'too_small' },
                        {
                            path: ['flows'],
                            message: 'Movimentações devem ser posteriores à referência.',
                            code: 'custom',
                        },
                        { path: ['flows', 0, 'date'], message: 'Invalid date', code: 'invalid_format' },
                    ],
                }),
            }),
        );
        const onSaved = renderEditor();
        submit();
        await waitFor(() =>
            expect(screen.getByRole('status').textContent).toBe(
                'Taxa: valor inválido · Movimentações: Movimentações devem ser posteriores à referência. · Movimentação 1: valor inválido',
            ),
        );
        expect(onSaved).not.toHaveBeenCalled();
    });

    it('hands the saved (parsed) assumptions back to the projection', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ assumptions: { ...saved, expectedRate: 12 } }),
        });
        vi.stubGlobal('fetch', fetchMock);
        const onSaved = renderEditor();
        submit();
        await waitFor(() => expect(onSaved).toHaveBeenCalled());
        expect(onSaved).toHaveBeenCalledWith('inv-1', { ...saved, expectedRate: 12 });
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/investments/inv-1/projection-assumptions',
            expect.objectContaining({ method: 'PUT' }),
        );
    });

    it('reports a generic error when the request fails', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'x' }) }),
        );
        renderEditor();
        submit();
        await waitFor(() =>
            expect(screen.getByRole('status').textContent).toBe('Não foi possível salvar as premissas.'),
        );
    });
});
