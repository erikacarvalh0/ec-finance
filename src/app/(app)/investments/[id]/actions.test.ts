import { beforeEach, describe, expect, it, vi } from 'vitest';

const { revalidatePath, requireCurrentUserId, updateMany } = vi.hoisted(() => ({
    revalidatePath: vi.fn(),
    requireCurrentUserId: vi.fn(),
    updateMany: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { investment: { updateMany } } }));
vi.mock('@/lib/auth/require-user', async (original) => ({
    ...(await original<typeof import('@/lib/auth/require-user')>()),
    requireCurrentUserId,
}));
vi.mock('@/modules/finance/service', () => ({ addInvestmentSnapshot: vi.fn() }));
vi.mock('@/modules/investments/cashflows', () => ({ recordInvestmentCashflow: vi.fn() }));

const { updateInvestmentAction, setInvestmentArchivedAction } = await import('./actions');

describe('investment detail actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireCurrentUserId.mockResolvedValue('user-a');
        updateMany.mockResolvedValue({ count: 1 });
    });

    it('edits only the owner’s investment and clears empty fields', async () => {
        const result = await updateInvestmentAction('inv-1', {
            name: ' CDB ',
            type: '',
            institution: 'Banco X',
            product: '',
            contractedRate: ' ',
        });

        expect(result).toEqual({ ok: true, data: undefined });
        expect(updateMany).toHaveBeenCalledWith({
            where: { id: 'inv-1', userId: 'user-a' },
            data: { name: 'CDB', type: null, institution: 'Banco X', product: null, contractedRate: null },
        });
        expect(revalidatePath).toHaveBeenCalledWith('/investments/inv-1');
    });

    it('rejects an unknown type and an empty name without writing', async () => {
        expect((await updateInvestmentAction('inv-1', { name: 'CDB', type: 'Cripto' })).ok).toBe(false);
        expect((await updateInvestmentAction('inv-1', { name: ' ', type: '' })).ok).toBe(false);
        expect(updateMany).not.toHaveBeenCalled();
    });

    it('archives and restores, and fails for an investment of someone else', async () => {
        await setInvestmentArchivedAction('inv-1', true);
        expect(updateMany.mock.calls[0][0].data.archivedAt).toBeInstanceOf(Date);
        await setInvestmentArchivedAction('inv-1', false);
        expect(updateMany.mock.calls[1][0].data).toEqual({ archivedAt: null });

        updateMany.mockResolvedValue({ count: 0 });
        expect((await setInvestmentArchivedAction('inv-2', true)).ok).toBe(false);
    });
});
