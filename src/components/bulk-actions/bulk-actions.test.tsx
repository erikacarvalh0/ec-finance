// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BulkActionsBar, RowCheckbox, RowSelectionProvider, SelectAllCheckbox, useRowSelection } from '.';
import { render } from '@/test/render';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const rows = [
    { id: 'r1', label: 'Mercado', sourceId: 'e1', payable: true },
    { id: 'r2', label: 'Fatura', sourceId: 'e2', payable: false },
];

function Harness({ unavailable }: { unavailable?: string }) {
    const selection = useRowSelection(rows.map((row) => row.id));
    const checked = rows.filter((row) => selection.isSelected(row.id));
    return (
        <>
            <BulkActionsBar
                selection={selection}
                noun={['despesa', 'despesas']}
                categories={[{ id: 'c1', name: 'Casa' }]}
                categoryUrl="/api/expenses/bulk-category"
                categoryTarget={{ count: checked.length, body: { ids: checked.map((row) => row.sourceId) } }}
                status={{
                    label: 'Marcar como pagas',
                    kind: 'expense',
                    items: checked
                        .filter((row) => row.payable)
                        .map((row) => ({ sourceId: row.sourceId, month: '2026-12' })),
                    unavailable,
                }}
            />
            <RowSelectionProvider selection={selection}>
                <SelectAllCheckbox />
                {rows.map((row) => (
                    <RowCheckbox key={row.id} id={row.id} label={row.label} />
                ))}
            </RowSelectionProvider>
        </>
    );
}

describe('bulk actions', () => {
    it('shows the bar only while rows are checked, and selects all from the header', async () => {
        const user = userEvent.setup();
        render(<Harness unavailable="Compras no cartão são pagas pela fatura." />);
        expect(screen.queryByRole('region', { name: 'Ações em lote' })).toBeNull();
        await user.click(screen.getByRole('checkbox', { name: 'Selecionar Mercado' }));
        const all = screen.getByRole('checkbox', { name: 'Selecionar todas as linhas' }) as HTMLInputElement;
        expect(all.indeterminate).toBe(true);
        expect(screen.getByText('1 linha selecionada')).toBeTruthy();
        await user.click(all);
        expect(screen.getByText('2 linhas selecionadas')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Limpar seleção' }));
        expect(screen.queryByRole('region', { name: 'Ações em lote' })).toBeNull();
    });

    it('marks only the payable rows as paid, and says why when none is', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchMock);
        render(<Harness unavailable="Compras no cartão são pagas pela fatura." />);
        await user.click(screen.getByRole('checkbox', { name: 'Selecionar Fatura' }));
        const bar = screen.getByRole('region', { name: 'Ações em lote' });
        expect((within(bar).getByRole('button', { name: 'Marcar como pagas' }) as HTMLButtonElement).disabled).toBe(
            true,
        );
        expect(within(bar).getByText('Compras no cartão são pagas pela fatura.')).toBeTruthy();

        await user.click(screen.getByRole('checkbox', { name: 'Selecionar Mercado' }));
        await user.click(within(bar).getByRole('button', { name: 'Marcar como pagas' }));
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        expect(fetchMock.mock.calls[0][0]).toBe('/api/forecast/bulk');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
            kind: 'expense',
            status: 'SETTLED',
            items: [{ sourceId: 'e1', month: '2026-12' }],
        });
        expect(await screen.findByText('1 despesa marcada como paga.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Ações em lote' })).toBeNull();
        expect(refresh).toHaveBeenCalled();
    });

    it('leaves the status button out when there is nothing to mark and no reason to give', async () => {
        const user = userEvent.setup();
        render(<Harness />);
        await user.click(screen.getByRole('checkbox', { name: 'Selecionar Fatura' }));
        expect(screen.getByRole('button', { name: 'Alterar categoria' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Marcar como pagas' })).toBeNull();
        await user.click(screen.getByRole('checkbox', { name: 'Selecionar Mercado' }));
        expect(screen.getByRole('button', { name: 'Marcar como pagas' })).toBeTruthy();
    });

    it('keeps the selection and explains a failure', async () => {
        const user = userEvent.setup();
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
        render(<Harness unavailable="Compras no cartão são pagas pela fatura." />);
        await user.click(screen.getByRole('checkbox', { name: 'Selecionar Mercado' }));
        await user.click(screen.getByRole('button', { name: 'Marcar como pagas' }));
        expect(await screen.findByText(/Não foi possível atualizar as linhas selecionadas/)).toBeTruthy();
        expect(screen.getByText('1 linha selecionada')).toBeTruthy();
    });
});
