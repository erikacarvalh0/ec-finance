// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { IncomeActions } from '.';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/components/finance/income-form', () => ({ IncomeForm: () => <p>record-edit-form</p> }));
vi.mock('@/components/finance/income-settle-form', () => ({
    IncomeSettleForm: () => <p>settle-form</p>,
}));
vi.mock('@/components/finance/end-recurrence-form', () => ({
    EndRecurrenceForm: ({ currentDate }: { currentDate: string }) => <p>end-recurrence {currentDate}</p>,
}));

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    refresh.mockClear();
});

const record = {
    kind: 'income' as const,
    id: 'i/1',
    amountInCents: '800000',
    type: 'RECURRING' as const,
    responsible: 'Ana',
    description: 'Salário',
    date: '2026-12-05',
    endsOn: '2027-06-30',
};

function setup({
    archived = false,
    type = record.type,
}: { archived?: boolean; type?: typeof record.type | 'OTHER' } = {}) {
    const user = userEvent.setup();
    render(
        <LiveListProvider>
            <ul>
                <LiveRows liveKey={LIVE_LISTS.incomes} rows={[{ id: 'i/1', node: <li>Salário</li> }]} />
            </ul>
            <IncomeActions record={{ ...record, type }} categories={[]} archived={archived} />
        </LiveListProvider>,
    );
    const choose = async (name: string) => {
        await user.click(screen.getByRole('button', { name: 'Ações de Salário' }));
        await user.click(screen.getByRole('button', { name }));
    };
    return { user, choose };
}

describe('IncomeActions', () => {
    it('offers ending a recurrence only for recurring incomes', async () => {
        const { user } = setup({ type: 'OTHER' });
        await user.click(screen.getByRole('button', { name: 'Ações de Salário' }));
        expect(screen.getByRole('button', { name: 'Editar entrada' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Encerrar recorrência' })).toBeNull();
    });

    it('records what was received in a month', async () => {
        await setup().choose('Registrar recebimento');
        expect(screen.getByRole('dialog', { name: 'Registrar recebimento: Salário' })).toBeTruthy();
        expect(screen.getByText('settle-form')).toBeTruthy();
    });

    it('opens the edit and end-recurrence dialogs', async () => {
        const { choose } = setup();
        await choose('Editar entrada');
        expect(screen.getByRole('dialog', { name: 'Editar entrada' })).toBeTruthy();
        expect(screen.getByText('record-edit-form')).toBeTruthy();
        cleanup();

        await setup().choose('Encerrar recorrência');
        expect(screen.getByRole('dialog', { name: 'Encerrar recorrência' })).toBeTruthy();
        expect(screen.getByText('end-recurrence 2027-06-30')).toBeTruthy();
    });

    it('archives after confirmation and removes the income from the list', async () => {
        const fetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetch);
        const { user, choose } = setup();

        await choose('Arquivar entrada');
        expect(screen.getByRole('dialog', { name: 'Deseja arquivar Salário?' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Confirmar' }));

        expect(fetch).toHaveBeenCalledWith(
            '/api/incomes/i%2F1/archive',
            expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ archived: true }) }),
        );
        expect(screen.queryByRole('listitem')).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(refresh).toHaveBeenCalled();
    });

    it('restores an archived income', async () => {
        const fetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetch);
        const { user, choose } = setup({ archived: true });

        await choose('Restaurar entrada');
        expect(screen.getByRole('dialog', { name: 'Restaurar entrada?' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Confirmar' }));
        expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ archived: false });
    });

    it('keeps the dialog open with an error when archiving fails', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
        const { user, choose } = setup();
        await choose('Arquivar entrada');
        await user.click(screen.getByRole('button', { name: 'Confirmar' }));

        expect((await screen.findByRole('alert')).textContent).toBe('Não foi possível atualizar a entrada.');
        expect(screen.getByRole('dialog')).toBeTruthy();
        expect(screen.getByRole('listitem')).toBeTruthy();
        expect(refresh).not.toHaveBeenCalled();
    });
});
