import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findMany, createIncome, listCategories, updateOwnedIncome, changeOwnedIncomeFrom } = vi.hoisted(() => ({
    findMany: vi.fn(),
    createIncome: vi.fn(),
    listCategories: vi.fn(),
    updateOwnedIncome: vi.fn(),
    changeOwnedIncomeFrom: vi.fn(),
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
vi.mock('@/modules/finance/edit-record', () => ({ updateOwnedIncome, changeOwnedIncomeFrom }));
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
    occurrences: [{ dueMonth: new Date('2026-11-01T00:00:00Z'), status: 'PENDING' }],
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
                    id: 'income-new:2026-11',
                    sourceId: 'income-new',
                    date: '15/11/2026',
                    description: 'Projeto',
                    type: 'Eventual',
                    category: 'Freelance',
                    month: '2026-11',
                    status: 'PENDING',
                },
            ],
        });
        const where = findMany.mock.calls[0][0].where;
        expect(where.AND[1]).toEqual({ id: 'income-new' });
        expect(where.AND[0]).toMatchObject({ userId: 'user-a', archivedAt: null, type: 'OTHER' });
    });

    it('returns no row when the income is outside the current filters', async () => {
        findMany.mockResolvedValue([]);
        await expect(createIncomeAction({ type: 'OTHER' }, 'type=OTHER')).resolves.toEqual({ ok: true, data: [] });
    });

    it("returns the edited income's row, searching the list it is in (active or archived)", async () => {
        updateOwnedIncome.mockResolvedValue({ ...income, archivedAt: new Date('2026-11-20T00:00:00Z') });
        findMany.mockResolvedValue([{ ...income, description: 'Projeto revisado' }]);
        const result = await updateIncomeAction(
            'income-new',
            { description: 'Projeto revisado' },
            'view=archived&month=2026-11',
        );
        expect(result).toMatchObject({ ok: true, data: [{ sourceId: 'income-new', description: 'Projeto revisado' }] });
        expect(findMany.mock.calls[0][0].where.AND[0]).toMatchObject({ archivedAt: { not: null } });
    });

    it('returns null when the edited row cannot be built, and rejects an empty id', async () => {
        updateOwnedIncome.mockResolvedValue(income);
        findMany.mockRejectedValue(new Error('db down'));
        await expect(updateIncomeAction('income-new', {})).resolves.toEqual({ ok: true, data: null });
        await expect(updateIncomeAction(' ', {})).resolves.toEqual({ ok: false, error: 'Invalid income update' });
    });
});

describe('updateIncomeAction with a change date', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        listCategories.mockResolvedValue([]);
    });

    it('splits the income and returns the new row first, then the original', async () => {
        changeOwnedIncomeFrom.mockResolvedValue({ income: { id: 'income-new', archivedAt: null }, createdId: 'raise' });
        findMany.mockImplementation(async ({ where }) => [{ ...income, id: where.AND[1].id }]);
        const edit = { type: 'RECURRING', amountInCents: '60000', description: 'Salário', date: '2026-01-05' };

        const result = await updateIncomeAction(
            'income-new',
            { ...edit, effectiveFrom: '2026-12-01' },
            'month=2026-11',
        );

        expect(changeOwnedIncomeFrom).toHaveBeenCalledWith(
            expect.anything(),
            'user-a',
            'income-new',
            edit,
            '2026-12-01',
        );
        expect(updateOwnedIncome).not.toHaveBeenCalled();
        expect(result).toMatchObject({ ok: true, data: [{ sourceId: 'raise' }, { sourceId: 'income-new' }] });
    });

    it('edits the whole income without a change date', async () => {
        updateOwnedIncome.mockResolvedValue(income);
        findMany.mockResolvedValue([income]);
        await updateIncomeAction('income-new', { type: 'OTHER', amountInCents: '100', effectiveFrom: '' });
        expect(updateOwnedIncome).toHaveBeenCalledWith(expect.anything(), 'user-a', 'income-new', {
            type: 'OTHER',
            amountInCents: '100',
        });
        expect(changeOwnedIncomeFrom).not.toHaveBeenCalled();
    });
});
