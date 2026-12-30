import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ setExpenseArchived: vi.fn() }));
vi.mock('@/modules/expenses/archive', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('PATCH /api/expenses/[id]/archive', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', { archived: true }), routeParams({ id: 'e1' }))).status).toBe(401);
        expect(service.setExpenseArchived).not.toHaveBeenCalled();
    });

    it("archives the session user's expense", async () => {
        service.setExpenseArchived.mockResolvedValue(true);
        const response = await PATCH(jsonRequest('PATCH', { archived: true }), routeParams({ id: 'e1' }));
        expect(service.setExpenseArchived).toHaveBeenCalledWith(expect.anything(), 'user-a', 'e1', true, undefined);
        expect(await response.json()).toEqual({ archived: true });

        const from = { month: '2026-12', chargeMonth: '2026-11' };
        await PATCH(jsonRequest('PATCH', { archived: true, from }), routeParams({ id: 'e1' }));
        expect(service.setExpenseArchived).toHaveBeenLastCalledWith(expect.anything(), 'user-a', 'e1', true, from);
    });

    it('validates the body and reports missing records', async () => {
        expect((await PATCH(jsonRequest('PATCH', { archived: 1 }), routeParams({ id: 'e1' }))).status).toBe(400);
        const from = { month: '2026-12', chargeMonth: '2027-01' };
        expect((await PATCH(jsonRequest('PATCH', { archived: true, from }), routeParams({ id: 'e1' }))).status).toBe(
            400,
        );
        expect(service.setExpenseArchived).not.toHaveBeenCalled();
        service.setExpenseArchived.mockResolvedValue(false);
        expect((await PATCH(jsonRequest('PATCH', { archived: true }), routeParams({ id: 'x' }))).status).toBe(404);
    });
});
