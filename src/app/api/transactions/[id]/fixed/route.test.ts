import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ markCardTransactionFixed: vi.fn() }));
vi.mock('@/modules/finance/fixed-expenses-service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 't1' });

describe('POST /api/transactions/[id]/fixed', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await POST(jsonRequest('POST'), ctx)).status).toBe(401);
        expect(service.markCardTransactionFixed).not.toHaveBeenCalled();
    });

    it("marks the session user's card transaction as fixed", async () => {
        const response = await POST(jsonRequest('POST'), ctx);
        expect(service.markCardTransactionFixed).toHaveBeenCalledWith(expect.anything(), 'user-a', 't1');
        expect(await response.json()).toEqual({ isFixed: true });
    });

    it('maps missing transactions to 404 and conflicts to 409', async () => {
        service.markCardTransactionFixed.mockRejectedValueOnce(new NotFoundError('Transaction not found'));
        expect((await POST(jsonRequest('POST'), ctx)).status).toBe(404);
        service.markCardTransactionFixed.mockRejectedValueOnce(new ConflictError('Already fixed'));
        expect((await POST(jsonRequest('POST'), ctx)).status).toBe(409);
    });
});
