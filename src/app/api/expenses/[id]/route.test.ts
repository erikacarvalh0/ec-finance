import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const edit = vi.hoisted(() => ({ updateOwnedExpense: vi.fn() }));
const remove = vi.hoisted(() => ({ deleteArchivedExpense: vi.fn() }));
vi.mock('@/modules/finance/edit-record', () => edit);
vi.mock('@/modules/expenses/delete', () => remove);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError } from '@/lib/errors';
import { DELETE, PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'e1' });

describe('/api/expenses/[id]', () => {
    it('rejects anonymous edits and deletions', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(401);
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(401);
        expect(edit.updateOwnedExpense).not.toHaveBeenCalled();
        expect(remove.deleteArchivedExpense).not.toHaveBeenCalled();
    });

    it('updates the expense owned by the session user', async () => {
        edit.updateOwnedExpense.mockResolvedValue({ id: 'e1', amountInCents: BigInt(15050) });
        const response = await PATCH(jsonRequest('PATCH', { description: 'Feira' }), ctx);
        expect(edit.updateOwnedExpense).toHaveBeenCalledWith(expect.anything(), 'user-a', 'e1', {
            description: 'Feira',
        });
        expect(await response.json()).toEqual({ expense: { id: 'e1', amountInCents: '15050' } });
    });

    it('maps a missing expense on edit to 404', async () => {
        edit.updateOwnedExpense.mockRejectedValue(new NotFoundError('Expense not found'));
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(404);
    });

    it('deletes only archived expenses without history', async () => {
        remove.deleteArchivedExpense.mockResolvedValueOnce('deleted');
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(204);
        expect(remove.deleteArchivedExpense).toHaveBeenCalledWith(expect.anything(), 'user-a', 'e1');
        remove.deleteArchivedExpense.mockResolvedValueOnce('not-found');
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(404);
        remove.deleteArchivedExpense.mockResolvedValueOnce('protected');
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(409);
    });
});
