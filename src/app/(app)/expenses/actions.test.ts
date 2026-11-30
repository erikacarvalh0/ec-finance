import { beforeEach, describe, expect, it, vi } from 'vitest';

const { revalidatePath, requireCurrentUserId, createExpense, updateOwnedExpense, createIncome } = vi.hoisted(() => ({
    revalidatePath: vi.fn(),
    requireCurrentUserId: vi.fn(),
    createExpense: vi.fn(),
    updateOwnedExpense: vi.fn(),
    createIncome: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { tag: 'prisma' } }));
vi.mock('@/lib/auth/require-user', async (original) => ({
    ...(await original<typeof import('@/lib/auth/require-user')>()),
    requireCurrentUserId,
}));
vi.mock('@/modules/finance/service', () => ({ createExpense, createIncome }));
vi.mock('@/modules/finance/edit-record', () => ({ updateOwnedExpense }));

const { createExpenseAction, updateExpenseAction } = await import('./actions');
const { createIncomeAction } = await import('../incomes/actions');
const { UnauthorizedError } = await import('@/lib/auth/require-user');

describe('finance server actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireCurrentUserId.mockResolvedValue('user-a');
    });

    it('creates an expense for the signed-in user and revalidates the views', async () => {
        await expect(createExpenseAction({ description: 'Mercado' })).resolves.toEqual({ ok: true });
        expect(createExpense).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', { description: 'Mercado' });
        expect(revalidatePath).toHaveBeenCalledWith('/expenses');
        expect(revalidatePath).toHaveBeenCalledWith('/');
    });

    it('updates an owned expense and rejects an empty id', async () => {
        await expect(updateExpenseAction('expense-a', { amountInCents: '100' })).resolves.toEqual({ ok: true });
        expect(updateOwnedExpense).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', 'expense-a', { amountInCents: '100' });

        await expect(updateExpenseAction(' ', {})).resolves.toEqual({ ok: false, error: 'Invalid expense update' });
    });

    it('creates an income and revalidates the incomes page', async () => {
        await expect(createIncomeAction({ type: 'SALARY' })).resolves.toEqual({ ok: true });
        expect(createIncome).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', { type: 'SALARY' });
        expect(revalidatePath).toHaveBeenCalledWith('/incomes');
    });

    it('does not write or revalidate for anonymous users', async () => {
        requireCurrentUserId.mockRejectedValue(new UnauthorizedError());

        await expect(createExpenseAction({})).resolves.toEqual({ ok: false, error: 'Unauthorized' });
        expect(createExpense).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });
});
