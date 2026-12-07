import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
    revalidatePath,
    requireCurrentUserId,
    createExpense,
    updateOwnedExpense,
    createIncome,
    listExpenseTableRecords,
    expenseRowData,
    listCategories,
} = vi.hoisted(() => ({
    listExpenseTableRecords: vi.fn(),
    expenseRowData: vi.fn(),
    listCategories: vi.fn(),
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
vi.mock('@/modules/expenses/table-history', () => ({ listExpenseTableRecords }));
vi.mock('./rows', () => ({ expenseRowData }));
vi.mock('@/modules/categories/service', () => ({ listCategories }));

const { createExpenseAction, updateExpenseAction } = await import('./actions');
const { createIncomeAction } = await import('../incomes/actions');
const { UnauthorizedError } = await import('@/lib/auth/require-user');

describe('finance server actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireCurrentUserId.mockResolvedValue('user-a');
    });

    it('creates an expense for the signed-in user and revalidates the views', async () => {
        createExpense.mockResolvedValue({ id: 'expense-new' });
        listExpenseTableRecords.mockResolvedValue([{ id: 'expense-new' }]);
        listCategories.mockResolvedValue([]);
        expenseRowData.mockReturnValue([{ id: 'expense-new:2026-10' }]);

        await expect(
            createExpenseAction({ description: 'Mercado' }, 'month=2026-10&type=FIXED&search=%20Mer%20'),
        ).resolves.toEqual({ ok: true, data: [{ id: 'expense-new:2026-10' }] });
        expect(createExpense).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', { description: 'Mercado' });
        expect(revalidatePath).toHaveBeenCalledWith('/expenses');
        expect(revalidatePath).toHaveBeenCalledWith('/');
        // The page's own query, narrowed to the new expense, decides whether it belongs to the view.
        expect(listExpenseTableRecords).toHaveBeenCalledWith(
            { tag: 'prisma' },
            'user-a',
            expect.objectContaining({ month: '2026-10', type: 'FIXED', search: 'Mer', archived: false }),
            { ids: ['expense-new'] },
        );
        expect(expenseRowData).toHaveBeenCalledWith(
            { id: 'expense-new' },
            expect.objectContaining({ month: '2026-10' }),
        );
    });

    it('returns no rows for the archived view, or when the rows cannot be built', async () => {
        createExpense.mockResolvedValue({ id: 'expense-new' });
        await expect(createExpenseAction({}, 'view=archived')).resolves.toEqual({ ok: true, data: [] });
        expect(listExpenseTableRecords).not.toHaveBeenCalled();

        listExpenseTableRecords.mockRejectedValue(new Error('db down'));
        listCategories.mockResolvedValue([]);
        // The expense is saved either way: no error, the page re-render shows it.
        await expect(createExpenseAction({}, '')).resolves.toEqual({ ok: true, data: [] });
    });

    it('updates an owned expense and rejects an empty id', async () => {
        // The mocked database cannot build the rows: the form then waits for the page re-render.
        await expect(updateExpenseAction('expense-a', { amountInCents: '100' })).resolves.toEqual({
            ok: true,
            data: null,
        });
        expect(updateOwnedExpense).toHaveBeenCalledWith({ tag: 'prisma' }, 'user-a', 'expense-a', {
            amountInCents: '100',
        });

        await expect(updateExpenseAction(' ', {})).resolves.toEqual({ ok: false, error: 'Invalid expense update' });
    });

    it('creates an income and revalidates the incomes page', async () => {
        createIncome.mockResolvedValue({ id: 'income-new' });
        // No rows here: the archived view and later pages never receive a new income.
        await expect(createIncomeAction({ type: 'SALARY' }, 'view=archived')).resolves.toEqual({ ok: true, data: [] });
        await expect(createIncomeAction({ type: 'SALARY' }, 'page=2')).resolves.toEqual({ ok: true, data: [] });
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
