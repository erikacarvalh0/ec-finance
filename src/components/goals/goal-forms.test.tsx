// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GoalDialogButton } from './goal-dialogs';
import { GoalContributionProjection } from './goal-contribution-projection';
import { GoalsTable } from './live-lists';
import { LiveListProvider, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { chooseOption } from '@/test/select';
import { render } from '@/test/render';

const { createGoalAction, addGoalMovementAction, setGoalInvestmentsAction, createInvestmentAction } = vi.hoisted(
    () => ({
        createInvestmentAction: vi.fn(),
        createGoalAction: vi.fn(),
        addGoalMovementAction: vi.fn(),
        setGoalInvestmentsAction: vi.fn(),
    }),
);

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/(app)/investments/actions', () => ({ createInvestmentAction }));
vi.mock('@/app/(app)/investments/[id]/actions', () => ({
    updateInvestmentAction: vi.fn(),
    addInvestmentSnapshotAction: vi.fn(),
    addInvestmentCashflowAction: vi.fn(),
    setInvestmentArchivedAction: vi.fn(),
}));
vi.mock('@/app/(app)/goals/actions', () => ({ createGoalAction, addGoalMovementAction, setGoalInvestmentsAction }));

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
    createGoalAction.mockReset();
    addGoalMovementAction.mockReset();
});

async function openGoalDialog(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Nova meta' }));
    return screen.getByRole('dialog', { name: 'Nova meta' });
}

const existing = {
    id: 'g0',
    name: 'Reserva',
    deadline: null,
    savedInCents: '0',
    targetInCents: '100000',
    investments: [],
    movements: [],
};

describe('goal dialogs', () => {
    it('creates a goal with masked amounts and shows it right away', async () => {
        createGoalAction.mockResolvedValue({
            ok: true,
            data: [
                {
                    id: 'g1',
                    name: 'Viagem',
                    targetInCents: BigInt(150050),
                    savedInCents: BigInt(20000),
                    deadline: null,
                },
            ],
        });
        const user = userEvent.setup();
        render(
            <LiveListProvider>
                <GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>
                <GoalsTable goals={[existing]} investments={[]} />
            </LiveListProvider>,
        );

        const dialog = await openGoalDialog(user);
        await user.type(within(dialog).getByLabelText('Nome da meta'), 'Viagem');
        await user.type(within(dialog).getByLabelText('Valor-alvo'), '150050');
        expect((within(dialog).getByLabelText('Valor-alvo') as HTMLInputElement).value).toBe('R$ 1.500,50');
        await user.type(within(dialog).getByLabelText('Valor já reservado'), '20000');
        await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }));

        await waitFor(() => expect(createGoalAction).toHaveBeenCalled());
        expect(createGoalAction.mock.calls[0][0]).toEqual({
            name: 'Viagem',
            targetInCents: '150050',
            savedInCents: '20000',
        });
        const table = screen.getByRole('region', { name: 'Metas' });
        expect(await within(table).findByRole('rowheader', { name: 'Viagem' })).toBeTruthy();
        expect(within(table).getByRole('rowheader', { name: 'Reserva' })).toBeTruthy();
        expect(within(table).getByLabelText('Progresso da meta Viagem')).toHaveProperty('value', 13);
        expect(screen.queryByRole('dialog', { name: 'Nova meta' })).toBeNull();
        expect(screen.getByText('Meta cadastrada.')).toBeTruthy();
    });

    it('links investments to the new goal, in place of the amount typed by hand', async () => {
        createGoalAction.mockResolvedValue({ ok: false });
        const user = userEvent.setup();
        render(
            <GoalDialogButton
                dialog="goal"
                investments={[
                    { id: 'cdb', name: 'CDB', balanceInCents: '80000' },
                    { id: 'lci', name: 'LCI', balanceInCents: null },
                ]}
            >
                Nova meta
            </GoalDialogButton>,
        );
        const dialog = await openGoalDialog(user);
        expect(within(dialog).queryByRole('button', { name: 'Cadastrar investimento' })).toBeNull();
        await user.type(within(dialog).getByLabelText('Nome da meta'), 'Viagem');
        await user.type(within(dialog).getByLabelText('Valor-alvo'), '150050');
        await user.type(within(dialog).getByLabelText('Valor já reservado'), '20000');
        expect(within(dialog).queryByRole('checkbox')).toBeNull();
        await user.click(within(dialog).getByRole('switch', { name: 'Ligar investimentos' }));
        expect(within(dialog).queryByLabelText('Valor já reservado')).toBeNull();

        await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }));
        expect(await within(dialog).findByText('Marque ao menos um investimento.')).toBeTruthy();
        expect(createGoalAction).not.toHaveBeenCalled();

        await user.click(within(dialog).getByRole('checkbox', { name: 'CDB' }));
        await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }));
        await waitFor(() =>
            expect(createGoalAction).toHaveBeenCalledWith(
                { name: 'Viagem', targetInCents: '150050', savedInCents: '0' },
                ['cdb'],
            ),
        );
    });

    it('ignores the checked investments when the switch is turned off again', async () => {
        createGoalAction.mockResolvedValue({ ok: false });
        const user = userEvent.setup();
        render(
            <GoalDialogButton dialog="goal" investments={[{ id: 'cdb', name: 'CDB', balanceInCents: '80000' }]}>
                Nova meta
            </GoalDialogButton>,
        );
        const dialog = await openGoalDialog(user);
        await user.type(within(dialog).getByLabelText('Nome da meta'), 'Viagem');
        await user.type(within(dialog).getByLabelText('Valor-alvo'), '150050');
        await user.click(within(dialog).getByRole('switch', { name: 'Ligar investimentos' }));
        await user.click(within(dialog).getByRole('checkbox', { name: 'CDB' }));
        await user.click(within(dialog).getByRole('switch', { name: 'Ligar investimentos' }));
        await user.type(within(dialog).getByLabelText('Valor já reservado'), '20000');
        await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }));
        await waitFor(() =>
            expect(createGoalAction).toHaveBeenCalledWith(
                { name: 'Viagem', targetInCents: '150050', savedInCents: '20000' },
                [],
            ),
        );
    });

    it('offers to register an investment when there is none', async () => {
        const user = userEvent.setup();
        render(<GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>);
        const dialog = await openGoalDialog(user);
        expect(within(dialog).queryByRole('checkbox')).toBeNull();
        await user.type(within(dialog).getByLabelText('Nome da meta'), 'Viagem');
        expect(within(dialog).queryByRole('button', { name: 'Cadastrar investimento' })).toBeNull();
        await user.click(within(dialog).getByRole('switch', { name: 'Ligar investimentos' }));
        await user.click(within(dialog).getByRole('button', { name: 'Cadastrar investimento' }));
        const investment = screen.getByRole('dialog', { name: 'Novo investimento' });
        await user.click(within(investment).getByRole('button', { name: 'Fechar' }));
        expect(screen.queryByRole('dialog', { name: 'Novo investimento' })).toBeNull();
        expect((within(dialog).getByLabelText('Nome da meta') as HTMLInputElement).value).toBe('Viagem');
    });

    it('keeps the dialog open when the target is zero', async () => {
        const user = userEvent.setup();
        render(<GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>);
        const dialog = await openGoalDialog(user);
        await user.type(within(dialog).getByLabelText('Nome da meta'), 'Viagem');
        await user.type(within(dialog).getByLabelText('Valor-alvo'), '0');
        await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }));
        expect(createGoalAction).not.toHaveBeenCalled();
        expect(screen.getByRole('dialog', { name: 'Nova meta' })).toBeTruthy();
    });

    it('reports a failed goal action and stays open', async () => {
        createGoalAction.mockResolvedValue({ ok: false });
        const user = userEvent.setup();
        render(<GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>);
        const dialog = await openGoalDialog(user);
        await user.type(within(dialog).getByLabelText('Nome da meta'), 'Reserva');
        await user.type(within(dialog).getByLabelText('Valor-alvo'), '1000');
        await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }));
        expect(await within(dialog).findByText('Não foi possível cadastrar a meta.')).toBeTruthy();
    });

    it('records a withdrawal and shows it in the history table', async () => {
        addGoalMovementAction.mockResolvedValue({
            ok: true,
            data: [
                {
                    id: 'm1',
                    type: 'WITHDRAWAL',
                    amountInCents: BigInt(7500),
                    createdAt: new Date('2026-12-07T12:00:00Z'),
                },
            ],
        });
        const user = userEvent.setup();
        render(
            <LiveListProvider>
                <GoalDialogButton dialog="movement" goal={{ id: 'goal-a', name: 'Viagem' }}>
                    Registrar movimentação
                </GoalDialogButton>
                <table>
                    <tbody>
                        <LiveRows liveKey={LIVE_LISTS.goalMovements('goal-a')} rows={[]} />
                    </tbody>
                </table>
            </LiveListProvider>,
        );

        await user.click(screen.getByRole('button', { name: 'Registrar movimentação' }));
        const dialog = screen.getByRole('dialog', { name: 'Registrar movimentação' });
        await chooseOption(user, within(dialog).getByRole('combobox', { name: 'Movimentação' }), 'Retirada');
        await user.type(within(dialog).getByLabelText('Valor'), '7500');
        await user.click(within(dialog).getByRole('button', { name: 'Registrar' }));

        expect(await screen.findByText('Movimentação registrada.')).toBeTruthy();
        expect(addGoalMovementAction).toHaveBeenLastCalledWith('goal-a', { type: 'WITHDRAWAL', amountInCents: '7500' });
        const row = screen.getByRole('row');
        expect(row.textContent).toMatch(/Retirada/);
        expect(row.textContent).toMatch(/R\$\s75,00/);
    });
});

describe('goal contribution projection', () => {
    it('estimates the months from a masked monthly amount', async () => {
        const user = userEvent.setup();
        render(<GoalContributionProjection targetInCents="100000" savedInCents="20000" />);
        expect(screen.getByText('Informe um aporte mensal para estimar o prazo.')).toBeTruthy();
        await user.type(screen.getByLabelText('Aporte mensal'), '20000');
        expect(screen.getByText('Prazo estimado: 4 mês(es).')).toBeTruthy();
    });

    it('says when the goal is already reached', () => {
        render(<GoalContributionProjection targetInCents="100000" savedInCents="100000" />);
        expect(screen.getByText('Meta já atingida.')).toBeTruthy();
    });

    it('links investments from the row menu, and a linked goal takes no movements by hand', async () => {
        setGoalInvestmentsAction.mockResolvedValue({ ok: true, data: ['cdb'] });
        const user = userEvent.setup();
        const linked = {
            ...existing,
            id: 'g1',
            name: 'Viagem',
            savedInCents: '50000',
            investments: [
                {
                    id: 'lci',
                    name: 'LCI',
                    archived: false,
                    balanceInCents: '100000',
                    goalCount: 2,
                    shareInCents: '50000',
                },
            ],
        };
        render(
            <LiveListProvider>
                <GoalsTable
                    goals={[existing, linked]}
                    investments={[
                        { id: 'cdb', name: 'CDB', balanceInCents: '80000' },
                        { id: 'lci', name: 'LCI', balanceInCents: '100000' },
                    ]}
                />
            </LiveListProvider>,
        );

        await user.click(screen.getByRole('button', { name: 'Ações de Viagem' }));
        expect(screen.queryByRole('button', { name: 'Registrar movimentação' })).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Ver detalhes' }));
        const details = screen.getByRole('dialog', { name: 'Viagem' });
        const shares = within(details).getByRole('region', { name: 'Investimentos da meta' });
        expect(within(shares).getByRole('row', { name: /LCI/ }).textContent).toMatch(/1 outra meta/);
        await user.click(within(details).getByRole('button', { name: 'Fechar' }));

        await user.click(screen.getByRole('button', { name: 'Ações de Reserva' }));
        await user.click(screen.getByRole('button', { name: 'Ligar investimentos' }));
        const dialog = screen.getByRole('dialog', { name: 'Ligar investimentos' });
        expect((within(dialog).getByRole('checkbox', { name: /LCI/ }) as HTMLInputElement).checked).toBe(false);
        await user.click(within(dialog).getByRole('checkbox', { name: /CDB/ }));
        await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

        await waitFor(() => expect(setGoalInvestmentsAction).toHaveBeenCalledWith('g0', ['cdb']));
        expect(await screen.findByText('Investimentos ligados. O valor reservado segue os saldos deles.')).toBeTruthy();
    });
});
