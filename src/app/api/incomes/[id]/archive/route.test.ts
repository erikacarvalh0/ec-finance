import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ setIncomeArchived: vi.fn() }));
vi.mock('@/modules/income/archive', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('PATCH /api/incomes/[id]/archive', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', { archived: true }), routeParams({ id: 'i1' }))).status).toBe(401);
        expect(service.setIncomeArchived).not.toHaveBeenCalled();
    });

    it("archives and restores the session user's income", async () => {
        service.setIncomeArchived.mockResolvedValue(true);
        const response = await PATCH(jsonRequest('PATCH', { archived: true }), routeParams({ id: 'i1' }));
        expect(service.setIncomeArchived).toHaveBeenCalledWith(expect.anything(), 'user-a', 'i1', true);
        expect(await response.json()).toEqual({ archived: true });
    });

    it('rejects bodies other than { archived: boolean } before reaching the service', async () => {
        for (const body of [{}, { archived: 'yes' }, { archived: true, extra: 1 }]) {
            expect((await PATCH(jsonRequest('PATCH', body), routeParams({ id: 'i1' }))).status).toBe(400);
        }
        expect(service.setIncomeArchived).not.toHaveBeenCalled();
    });

    it('answers 404 when the income is missing or already in that state', async () => {
        service.setIncomeArchived.mockResolvedValue(false);
        expect((await PATCH(jsonRequest('PATCH', { archived: false }), routeParams({ id: 'x' }))).status).toBe(404);
    });
});
