// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { LiveListProvider } from '@/components/live-list';
import {
    InvestmentHeaderActions,
    InvestmentRowActions,
    NewInvestmentButton,
    SnapshotRowActions,
} from './investment-actions';
import { render } from '@/test/render';

const actions = vi.hoisted(() => ({
    createInvestmentAction: vi.fn(),
    updateInvestmentAction: vi.fn(),
    setInvestmentArchivedAction: vi.fn(),
    addInvestmentSnapshotAction: vi.fn(),
    addInvestmentCashflowAction: vi.fn(),
}));
const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

vi.mock('@/app/(app)/investments/actions', () => ({ createInvestmentAction: actions.createInvestmentAction }));
vi.mock('@/app/(app)/investments/[id]/actions', () => ({
    updateInvestmentAction: actions.updateInvestmentAction,
    setInvestmentArchivedAction: actions.setInvestmentArchivedAction,
    addInvestmentSnapshotAction: actions.addInvestmentSnapshotAction,
    addInvestmentCashflowAction: actions.addInvestmentCashflowAction,
}));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push, refresh }),
    useSearchParams: () => new URLSearchParams('type=Renda+Fixa'),
}));

beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Object.values(actions).forEach((action) => action.mockReset());
    push.mockReset();
    refresh.mockReset();
});

const cdb = {
    id: 'inv-1',
    name: 'CDB Banco X',
    type: 'Renda Fixa',
    institution: 'Banco X',
    product: 'CDB 110% CDI',
    contractedRate: '110% CDI',
    archived: false,
};

const inProvider = (node: React.ReactNode) => render(<LiveListProvider>{node}</LiveListProvider>);

describe('investment actions', () => {
    it('registers an investment with its first balance from the dialog', async () => {
        const user = userEvent.setup();
        actions.createInvestmentAction.mockResolvedValue({ ok: true, data: [] });
        inProvider(<NewInvestmentButton institutions={['Banco X']} />);

        await user.click(screen.getByRole('button', { name: 'Novo investimento' }));
        const dialog = screen.getByRole('dialog', { name: 'Novo investimento' });
        await user.type(within(dialog).getByLabelText('Descrição'), 'Tesouro IPCA');
        await user.type(within(dialog).getByLabelText('Valor aplicado'), '150000');
        expect((within(dialog).getByLabelText('Valor aplicado') as HTMLInputElement).value).toBe('R$ 1.500,00');
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Tipo' }), 'Tesouro Direto');
        await user.click(within(dialog).getByRole('button', { name: 'Cadastrar investimento' }));

        await waitFor(() => expect(actions.createInvestmentAction).toHaveBeenCalled());
        const [input, search] = actions.createInvestmentAction.mock.calls[0];
        expect(input).toMatchObject({ name: 'Tesouro IPCA', type: 'Tesouro Direto', amountInCents: '150000' });
        expect(input.appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(search).toBe('type=Renda+Fixa');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByText('Investimento cadastrado.')).toBeTruthy();
    });

    it('picks an institution already used or asks for the name of a new one', async () => {
        const user = userEvent.setup();
        actions.createInvestmentAction.mockClear();
        actions.createInvestmentAction.mockResolvedValue({ ok: true, data: [] });
        inProvider(<NewInvestmentButton institutions={['Banco X']} />);

        for (const [option, name] of [
            ['Banco X', 'Banco X'],
            ['Outra instituição', 'Banco Novo'],
        ]) {
            await user.click(screen.getByRole('button', { name: 'Novo investimento' }));
            const dialog = screen.getByRole('dialog', { name: 'Novo investimento' });
            await user.type(within(dialog).getByLabelText('Descrição'), 'CDB');
            await user.type(within(dialog).getByLabelText('Valor aplicado'), '150000');
            await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Tipo' }), 'Renda Fixa');
            expect(within(dialog).queryByLabelText('Nome da instituição')).toBeNull();
            await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Instituição' }), option);
            if (option !== name) await user.type(within(dialog).getByLabelText('Nome da instituição'), name);
            await user.click(within(dialog).getByRole('button', { name: 'Cadastrar investimento' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
            expect(actions.createInvestmentAction.mock.lastCall?.[0]).toMatchObject({ institution: name });
            expect(actions.createInvestmentAction.mock.lastCall?.[0]).not.toHaveProperty('pickedInstitution');
        }
    });

    it('keeps the form usable when an optional field is cleared', async () => {
        const user = userEvent.setup();
        inProvider(<InvestmentRowActions investment={cdb} />);
        await user.click(screen.getByRole('button', { name: 'Ações de CDB Banco X' }));
        await user.click(screen.getByRole('button', { name: 'Editar' }));
        const dialog = screen.getByRole('dialog', { name: 'Editar investimento' });
        for (const label of ['Instituição', 'Ativo / produto', 'Taxa / rentabilidade']) {
            const field = within(dialog).getByLabelText(label);
            await user.clear(field);
            expect(field.classList.contains('error')).toBe(false);
        }
        const save = within(dialog).getByRole('button', { name: 'Salvar alterações' }) as HTMLButtonElement;
        expect(save.disabled).toBe(false);
    });

    it('updates the balance and registers a movement from the detail page buttons', async () => {
        const user = userEvent.setup();
        actions.addInvestmentSnapshotAction.mockResolvedValue({
            ok: true,
            data: [{ id: 'snap-2', amountInCents: BigInt(112000), recordedAt: new Date('2026-12-01T00:00:00Z') }],
        });
        actions.addInvestmentCashflowAction.mockResolvedValue({
            ok: true,
            data: [{ id: 'flow-1', type: 'DEPOSIT', amountInCents: BigInt(5000), occurredAt: new Date('2026-12-01') }],
        });
        inProvider(<InvestmentHeaderActions investment={cdb} />);

        await user.click(screen.getByRole('button', { name: 'Atualizar saldo' }));
        let dialog = screen.getByRole('dialog', { name: 'Atualizar saldo' });
        await user.type(within(dialog).getByLabelText('Saldo'), '112000');
        await user.click(within(dialog).getByRole('button', { name: 'Registrar saldo' }));
        await waitFor(() => expect(actions.addInvestmentSnapshotAction).toHaveBeenCalled());
        expect(actions.addInvestmentSnapshotAction.mock.calls[0][0]).toBe('inv-1');
        expect(actions.addInvestmentSnapshotAction.mock.calls[0][1]).toMatchObject({ amountInCents: '112000' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(refresh).toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: 'Registrar movimentação' }));
        dialog = screen.getByRole('dialog', { name: 'Registrar movimentação' });
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Movimentação' }), 'Resgate');
        await user.type(within(dialog).getByLabelText('Valor'), '5000');
        await user.click(within(dialog).getByRole('button', { name: 'Registrar movimentação' }));
        await waitFor(() => expect(actions.addInvestmentCashflowAction).toHaveBeenCalled());
        expect(actions.addInvestmentCashflowAction.mock.calls[0][1]).toMatchObject({
            type: 'WITHDRAWAL',
            amountInCents: '5000',
        });
    });

    it('keeps the dialog open with the reason when a movement is rejected', async () => {
        const user = userEvent.setup();
        actions.addInvestmentCashflowAction.mockResolvedValue({
            ok: false,
            error: 'Movimentações devem ser posteriores à referência.',
        });
        inProvider(<InvestmentHeaderActions investment={cdb} />);

        await user.click(screen.getByRole('button', { name: 'Registrar movimentação' }));
        const dialog = screen.getByRole('dialog', { name: 'Registrar movimentação' });
        await user.type(within(dialog).getByLabelText('Valor'), '5000');
        await user.click(within(dialog).getByRole('button', { name: 'Registrar movimentação' }));

        expect(await within(dialog).findByText('Movimentações devem ser posteriores à referência.')).toBeTruthy();
        expect(screen.getByRole('dialog', { name: 'Registrar movimentação' })).toBeTruthy();
    });

    it('edits and archives from the row menu', async () => {
        const user = userEvent.setup();
        actions.updateInvestmentAction.mockResolvedValue({ ok: true, data: undefined });
        actions.setInvestmentArchivedAction.mockResolvedValue({ ok: true, data: undefined });
        inProvider(<InvestmentRowActions investment={cdb} />);

        await user.click(screen.getByRole('button', { name: 'Ações de CDB Banco X' }));
        await user.click(screen.getByRole('button', { name: 'Editar' }));
        const dialog = screen.getByRole('dialog', { name: 'Editar investimento' });
        expect((within(dialog).getByLabelText('Instituição') as HTMLInputElement).value).toBe('Banco X');
        const name = within(dialog).getByLabelText('Descrição');
        await user.clear(name);
        await user.type(name, 'CDB Banco Y');
        await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
        await waitFor(() => expect(actions.updateInvestmentAction).toHaveBeenCalled());
        expect(actions.updateInvestmentAction.mock.calls[0]).toEqual([
            'inv-1',
            {
                name: 'CDB Banco Y',
                type: 'Renda Fixa',
                institution: 'Banco X',
                product: 'CDB 110% CDI',
                contractedRate: '110% CDI',
            },
        ]);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        await user.click(screen.getByRole('button', { name: 'Ações de CDB Banco X' }));
        await user.click(screen.getByRole('button', { name: 'Arquivar' }));
        const confirm = screen.getByRole('dialog', { name: 'Arquivar CDB Banco X?' });
        await user.click(within(confirm).getByRole('button', { name: 'Arquivar' }));
        await waitFor(() => expect(actions.setInvestmentArchivedAction).toHaveBeenCalledWith('inv-1', true));
    });

    it('opens the detail page from the row menu', async () => {
        const user = userEvent.setup();
        inProvider(<InvestmentRowActions investment={cdb} />);
        await user.click(screen.getByRole('button', { name: 'Ações de CDB Banco X' }));
        await user.click(screen.getByRole('button', { name: 'Ver detalhes' }));
        expect(push).toHaveBeenCalledWith('/investments/inv-1');
    });

    it('corrects a balance through the API', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ snapshot: { id: 'snap-1', amountInCents: '120000', recordedAt: '2026-11-30' } }),
        });
        vi.stubGlobal('fetch', fetchMock);
        inProvider(
            <SnapshotRowActions
                investment={{ id: 'inv-1', name: 'CDB Banco X' }}
                snapshot={{ id: 'snap-1', amountInCents: '100000', recordedAt: '2026-11-30' }}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Ações do saldo de 30/11/2026' }));
        await user.click(screen.getByRole('button', { name: 'Corrigir' }));
        const dialog = screen.getByRole('dialog', { name: 'Corrigir saldo' });
        const amount = within(dialog).getByLabelText('Saldo') as HTMLInputElement;
        expect(amount.value).toBe('R$ 1.000,00');
        await user.clear(amount);
        await user.type(amount, '120000');
        await user.click(within(dialog).getByRole('button', { name: 'Salvar correção' }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(fetchMock.mock.calls[0][0]).toBe('/api/investments/inv-1/snapshots/snap-1');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
            amountInCents: '120000',
            recordedAt: '2026-11-30',
        });
    });
});
