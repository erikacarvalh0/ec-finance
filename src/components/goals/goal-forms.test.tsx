// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinancialGoalForm } from './financial-goal-form';
import { GoalMovementForm } from './goal-movement-form';
import { GoalContributionProjection } from './goal-contribution-projection';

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
