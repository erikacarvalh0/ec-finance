// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExpenseForm, InvestmentForm } from './forms';
import { currentDate } from '@/lib/local-date';

const { addInvestmentSnapshotAction, refresh } = vi.hoisted(() => ({
    addInvestmentSnapshotAction: vi.fn(),
    refresh: vi.fn(),
}));
vi.mock('@/app/(app)/incomes/actions', () => ({ createIncomeAction: vi.fn(), updateIncomeAction: vi.fn() }));
vi.mock('@/app/(app)/expenses/actions', () => ({ createExpenseAction: vi.fn(), updateExpenseAction: vi.fn() }));
vi.mock('@/app/(app)/investments/[id]/actions', () => ({ addInvestmentSnapshotAction }));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh }),
    useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
    cleanup();
    refresh.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('finance forms', () => {
    it('shows all expense fields with one installment selected by default', () => {
        render(<ExpenseForm />);

        expect(screen.getByLabelText('Descrição')).toBeTruthy();
        expect(screen.getByLabelText('Valor (R$)')).toBeTruthy();
        expect(screen.getByLabelText('Forma de pagamento')).toBeTruthy();
        expect(screen.getByLabelText('Tipo')).toBeTruthy();
        expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe(
            currentDate().split('-').reverse().join('/'),
        );
        expect((screen.getByLabelText('Parcelas') as HTMLInputElement).value).toBe('1');
    });

    it('separates investment creation and valuation update', () => {
        const { rerender } = render(<InvestmentForm />);

        expect(screen.getByLabelText('Nome do investimento')).toBeTruthy();

        rerender(<InvestmentForm investmentId="investment-a" />);

        expect(screen.getByLabelText('Valor atualizado (R$)')).toBeTruthy();
        expect(screen.getByLabelText('Data da atualização')).toBeTruthy();
    });

    it('saves a valuation through the Server Action, without a separate refresh', async () => {
        const user = userEvent.setup();
        addInvestmentSnapshotAction.mockResolvedValue({ ok: true, data: [] });
        refresh.mockClear();
        render(<InvestmentForm investmentId="investment-a" />);
        await user.type(screen.getByLabelText('Valor atualizado (R$)'), '1500');
        await user.type(screen.getByLabelText('Data da atualização'), '2026-11-30');
        await user.click(screen.getByRole('button', { name: 'Registrar saldo atualizado' }));
        expect(addInvestmentSnapshotAction).toHaveBeenCalledWith('investment-a', {
            amountInCents: '150000',
            recordedAt: '2026-11-30',
        });
        expect(refresh).not.toHaveBeenCalled();
    });
});
