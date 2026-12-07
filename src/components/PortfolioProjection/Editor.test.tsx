// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ProjectionAssumptions } from '@/modules/investments/projection-assumptions';
import { ProjectionEditor } from './Editor';

const saved: ProjectionAssumptions = {
    initialBalanceInCents: '100000',
    referenceDate: '2026-11-30',
    expectedRate: 10,
    periodicity: 'ANNUAL',
    rateKind: 'FIXED',
    maturityDate: null,
    reinvestmentAnnualRate: null,
    costsAndTaxes: 'GROSS',
    flows: [],
};
const items = [{ id: 'inv-1', name: 'CDB', assumptions: { BASE: saved } }];

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function renderEditor(onSaved = vi.fn()) {
    render(<ProjectionEditor items={items} scenario="BASE" today="2026-11-30" onClose={vi.fn()} onSaved={onSaved} />);
    return onSaved;
}
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar premissas' }));

describe('ProjectionEditor', () => {
    it('prefills the fields from the server-validated assumptions', () => {
        renderEditor();
        expect((screen.getByLabelText('Saldo inicial (centavos)') as HTMLInputElement).value).toBe('100000');
        expect((screen.getByLabelText('Taxa esperada (%)') as HTMLInputElement).value).toBe('10');
    });

    it('shows the validation issues returned by the API', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: false,
                status: 400,
                json: async () => ({
                    error: 'Premissas inválidas',
                    issues: [
                        { path: ['expectedRate'], message: 'Too small' },
                        { path: ['flows', 0, 'date'], message: 'Invalid date' },
                    ],
                }),
            }),
        );
        const onSaved = renderEditor();
        submit();
        await waitFor(() =>
            expect(screen.getByRole('status').textContent).toBe('expectedRate: Too small · flows.0.date: Invalid date'),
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
        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Premissas salvas.'));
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
