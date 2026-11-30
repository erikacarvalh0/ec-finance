// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExpenseForm, IncomeForm, InvestmentForm, MarkFixedButton } from './forms';

const { createIncomeAction, refresh } = vi.hoisted(() => ({ createIncomeAction: vi.fn(), refresh: vi.fn() }));
vi.mock('@/app/(app)/incomes/actions', () => ({ createIncomeAction }));
vi.mock('@/app/(app)/expenses/actions', () => ({ createExpenseAction: vi.fn(), updateExpenseAction: vi.fn() }));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh }),
}));

afterEach(() => {
    cleanup();
    createIncomeAction.mockReset();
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
        expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe(new Date().toLocaleDateString('pt-BR'));
        expect((screen.getByLabelText('Parcelas') as HTMLInputElement).value).toBe('1');
    });

    it('keeps required fields visible and changes type guidance', async () => {
        const user = userEvent.setup();

        render(<IncomeForm />);

        expect(screen.queryByLabelText('Responsável')).toBeNull();

        await user.selectOptions(screen.getByLabelText('Tipo'), 'RECURRING');

        expect(screen.queryByLabelText('Responsável')).toBeNull();
        expect(screen.getByText('Se repete todos os meses.')).toBeTruthy();
        expect(screen.getByLabelText('Descrição')).toBeTruthy();
        expect(screen.getByLabelText('Data da entrada')).toBeTruthy();
        await user.selectOptions(screen.getByLabelText('Tipo'), 'OTHER');
        expect(screen.getByText('Acontece uma única vez.')).toBeTruthy();
        await user.type(screen.getByLabelText('Valor (R$)'), '123456');
        expect((screen.getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('1.234,56');
    });

    it('separates investment creation and valuation update', () => {
        const { rerender } = render(<InvestmentForm />);

        expect(screen.getByLabelText('Nome do investimento')).toBeTruthy();

        rerender(<InvestmentForm investmentId="investment-a" />);

        expect(screen.getByLabelText('Valor atualizado (R$)')).toBeTruthy();
        expect(screen.getByLabelText('Data da atualização')).toBeTruthy();
    });

    async function fillIncome(user: ReturnType<typeof userEvent.setup>) {
        await user.type(screen.getByLabelText('Descrição'), 'Projeto');
        await user.type(screen.getByLabelText('Valor (R$)'), '50000');
        await user.type(screen.getByLabelText('Data da entrada'), '15/11/2026');
        await user.selectOptions(screen.getByLabelText('Tipo'), 'OTHER');
        await user.selectOptions(screen.getByLabelText('Categoria'), 'category-a');
    }

    it('creates an income through the Server Action, without a separate refresh', async () => {
        const user = userEvent.setup();
        const onSuccess = vi.fn();
        createIncomeAction.mockResolvedValue({ ok: true });
        render(<IncomeForm categories={[{ id: 'category-a', name: 'Freelance' }]} onSuccess={onSuccess} />);

        await fillIncome(user);
        await user.click(screen.getByRole('button', { name: 'Salvar entrada' }));

        expect(createIncomeAction).toHaveBeenCalledWith({
            type: 'OTHER', categoryId: 'category-a', amountInCents: '50000', description: 'Projeto', date: '2026-11-15',
        });
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('shows the action error and keeps the dialog open', async () => {
        const user = userEvent.setup();
        const onSuccess = vi.fn();
        createIncomeAction.mockResolvedValue({ ok: false, error: 'Category not found' });
        render(<IncomeForm categories={[{ id: 'category-a', name: 'Freelance' }]} onSuccess={onSuccess} />);

        await fillIncome(user);
        await user.click(screen.getByRole('button', { name: 'Salvar entrada' }));

        expect(await screen.findByText('Category not found')).toBeTruthy();
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('marks a credit-card transaction as fixed through the API', async () => {
        const user = userEvent.setup();
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
        } as Response);
        vi.stubGlobal('fetch', fetchMock);

        render(<MarkFixedButton transactionId="transaction-a" />);

        await user.click(screen.getByRole('button', { name: 'Marcar como fixa' }));

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/transactions/transaction-a/fixed',
            expect.objectContaining({
                method: 'POST',
                credentials: 'same-origin',
            }),
        );
    });
});
