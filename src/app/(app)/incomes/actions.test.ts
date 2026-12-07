import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findMany, createIncome, listCategories, updateOwnedIncome } = vi.hoisted(() => ({
    findMany: vi.fn(),
    createIncome: vi.fn(),
    listCategories: vi.fn(),
    updateOwnedIncome: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { income: { findMany } } }));
vi.mock('@/lib/auth/require-user', async (original) => ({
    ...(await original<typeof import('@/lib/auth/require-user')>()),
    requireCurrentUserId: vi.fn().mockResolvedValue('user-a'),
}));
vi.mock('@/modules/finance/service', () => ({ createIncome }));
vi.mock('@/modules/categories/service', () => ({ listCategories }));
vi.mock('@/modules/finance/edit-record', () => ({ updateOwnedIncome }));
vi.mock('@/components/IncomeActions', () => ({ IncomeActions: () => null }));

const { createIncomeAction, updateIncomeAction } = await import('./actions');

const income = {
    id: 'income-new',
    userId: 'user-a',
    amountInCents: BigInt(50000),
    type: 'OTHER',
    categoryId: 'cat-a',
    responsible: null,
    description: 'Projeto',
    date: new Date('2026-11-15T00:00:00Z'),
    endsOn: null,
    archivedAt: null,
    createdAt: new Date('2026-11-30T12:00:00Z'),
};

describe('createIncomeAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        createIncome.mockResolvedValue({ id: 'income-new' });
        listCategories.mockResolvedValue([{ id: 'cat-a', name: 'Freelance' }]);
    });

    it("returns the new income's row, using the page's filters narrowed to it", async () => {
        findMany.mockResolvedValue([income]);
        const result = await createIncomeAction({ type: 'OTHER' }, 'month=2026-11&type=OTHER');
        expect(result).toMatchObject({
            ok: true,
            data: [
                {
                    id: 'income-new',
                    date: '15/11/2026',
                    description: 'Projeto',
                    type: 'Eventual',
                    category: 'Freelance',
                },
            ],
        });
        const where = findMany.mock.calls[0][0].where;
        expect(where.AND[1]).toEqual({ id: 'income-new' });
        expect(where.AND[0]).toMatchObject({ userId: 'user-a', archivedAt: null, type: 'OTHER' });
    });

    it('returns no row when the income is outside the current filters', async () => {
        findMany.mockResolvedValue([]);
        await expect(createIncomeAction({ type: 'SALARY' }, 'type=OTHER')).resolves.toEqual({ ok: true, data: [] });
    });

    it("returns the edited income's row, searching the list it is in (active or archived)", async () => {
        updateOwnedIncome.mockResolvedValue({ ...income, archivedAt: new Date('2026-11-20T00:00:00Z') });
        findMany.mockResolvedValue([{ ...income, description: 'Projeto revisado' }]);
        const result = await updateIncomeAction('income-new', { description: 'Projeto revisado' }, 'view=archived');
        expect(result).toMatchObject({ ok: true, data: [{ id: 'income-new', description: 'Projeto revisado' }] });
        expect(findMany.mock.calls[0][0].where.AND[0]).toMatchObject({ archivedAt: { not: null } });
    });

    it('returns null when the edited row cannot be built, and rejects an empty id', async () => {
        updateOwnedIncome.mockResolvedValue(income);
        findMany.mockRejectedValue(new Error('db down'));
        await expect(updateIncomeAction('income-new', {})).resolves.toEqual({ ok: true, data: null });
        await expect(updateIncomeAction(' ', {})).resolves.toEqual({ ok: false, error: 'Invalid income update' });
    });
});
