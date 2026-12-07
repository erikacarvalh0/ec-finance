// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinancialGoalForm } from './financial-goal-form';
import { GoalMovementForm } from './goal-movement-form';
import { GoalContributionProjection } from './goal-contribution-projection';
import { LiveListProvider, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { chooseOption } from '@/test/select';

const { createGoalAction, addGoalMovementAction } = vi.hoisted(() => ({
    createGoalAction: vi.fn(),
    addGoalMovementAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/app/(app)/goals/actions', () => ({ createGoalAction, addGoalMovementAction }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('goal forms in reais', () => {
    it('sends goal amounts typed in reais as cents', async () => {
        createGoalAction.mockResolvedValue({ ok: true, data: [] });
        const user = userEvent.setup();

        render(<FinancialGoalForm />);
        await user.type(screen.getByLabelText('Nome da meta'), 'Viagem');
        await user.type(screen.getByLabelText('Valor-alvo (R$)'), '1500,50');
        await user.clear(screen.getByLabelText('Valor já reservado (R$)'));
        await user.type(screen.getByLabelText('Valor já reservado (R$)'), '200');
        await user.click(screen.getByRole('button', { name: 'Criar meta' }));

        await waitFor(() => expect(createGoalAction).toHaveBeenCalledTimes(1));
        expect(createGoalAction).toHaveBeenCalledWith({
            name: 'Viagem',
            targetInCents: '150050',
            savedInCents: '20000',
        });
        expect(await screen.findByText('Meta cadastrada.')).toBeTruthy();
    });

    it('rejects a zero target without calling the API', async () => {
        createGoalAction.mockClear();
        const user = userEvent.setup();

        render(<FinancialGoalForm />);
        await user.type(screen.getByLabelText('Nome da meta'), 'Viagem');
        await user.type(screen.getByLabelText('Valor-alvo (R$)'), '0');
        await user.click(screen.getByRole('button', { name: 'Criar meta' }));

        expect(await screen.findByText('Informe um valor-alvo maior que zero.')).toBeTruthy();
        expect(createGoalAction).not.toHaveBeenCalled();
    });

    it('sends a movement typed in reais as cents', async () => {
        addGoalMovementAction.mockResolvedValue({ ok: true, data: [] });
        const user = userEvent.setup();

        render(<GoalMovementForm goalId="goal-a" />);
        await user.type(screen.getByLabelText('Valor (R$)'), '99.9');
        await user.click(screen.getByRole('button', { name: 'Registrar' }));

        await waitFor(() => expect(addGoalMovementAction).toHaveBeenCalledTimes(1));
        expect(addGoalMovementAction).toHaveBeenCalledWith('goal-a', { type: 'DEPOSIT', amountInCents: '9990' });
    });

    it('projects monthly contributions typed in reais', async () => {
        const user = userEvent.setup();

        render(<GoalContributionProjection targetInCents="100000" savedInCents="0" />);
        const input = screen.getByLabelText('Aporte mensal (R$)');
        await user.clear(input);
        await user.type(input, '250,00');
        expect(screen.getByText('Prazo estimado: 4 mês(es).')).toBeTruthy();

        await user.clear(input);
        await user.type(input, '12,345');
        expect(screen.getByRole('alert').textContent).toBe(
            'Informe um valor não negativo em reais, com até duas casas decimais.',
        );
    });
});

describe('goal forms after saving', () => {
    it('shows a new goal right away and resets the form', async () => {
        createGoalAction.mockResolvedValue({
            ok: true,
            data: [
                { id: 'g1', name: 'Viagem', targetInCents: BigInt(500000), savedInCents: BigInt(0), deadline: null },
            ],
        });
        const user = userEvent.setup();
        render(
            <LiveListProvider>
                <FinancialGoalForm />
                <LiveRows liveKey={LIVE_LISTS.goals} rows={[]} />
            </LiveListProvider>,
        );

        await user.type(screen.getByLabelText('Nome da meta'), 'Viagem');
        await user.type(screen.getByLabelText('Valor-alvo (R$)'), '5000');
        await user.click(screen.getByRole('button', { name: 'Criar meta' }));

        expect(await screen.findByRole('heading', { name: 'Viagem' })).toBeTruthy();
        expect((screen.getByLabelText('Nome da meta') as HTMLInputElement).value).toBe('');
    });

    it('reports a failed goal action', async () => {
        createGoalAction.mockResolvedValue({ ok: false });
        const user = userEvent.setup();
        render(<FinancialGoalForm />);
        await user.type(screen.getByLabelText('Nome da meta'), 'Reserva');
        await user.type(screen.getByLabelText('Valor-alvo (R$)'), '10');
        await user.click(screen.getByRole('button', { name: 'Criar meta' }));
        expect(await screen.findByText('Não foi possível cadastrar a meta.')).toBeTruthy();
    });

    it('records a withdrawal and shows it in the history', async () => {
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
                <GoalMovementForm goalId="goal-a" />
                <ul>
                    <LiveRows liveKey={LIVE_LISTS.goalMovements('goal-a')} rows={[]} />
                </ul>
            </LiveListProvider>,
        );

        await chooseOption(user, screen.getByRole('combobox', { name: 'Movimentação' }), 'Retirada');
        await user.type(screen.getByLabelText('Valor (R$)'), '75,00');
        await user.click(screen.getByRole('button', { name: 'Registrar' }));

        expect(await screen.findByText('Movimentação registrada.')).toBeTruthy();
        expect(addGoalMovementAction).toHaveBeenLastCalledWith('goal-a', { type: 'WITHDRAWAL', amountInCents: '7500' });
        expect(document.body.textContent).toMatch(/Retirada: R\$\s75,00/);
    });

    it('rejects a movement with more than two decimals without calling the server', async () => {
        addGoalMovementAction.mockClear();
        const user = userEvent.setup();
        render(<GoalMovementForm goalId="goal-a" />);
        await user.type(screen.getByLabelText('Valor (R$)'), '1,234');
        await user.click(screen.getByRole('button', { name: 'Registrar' }));
        expect(await screen.findByText('Informe um valor válido, com até duas casas decimais.')).toBeTruthy();
        expect(addGoalMovementAction).not.toHaveBeenCalled();
    });
});
