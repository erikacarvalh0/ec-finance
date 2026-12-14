import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ setImportedExpenseFixed: vi.fn() }));
vi.mock('@/modules/expenses/fixed', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { DELETE, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 't1' });

describe('/api/expenses/[id]/fixed', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await POST(jsonRequest('POST'), ctx)).status).toBe(401);
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(401);
        expect(service.setImportedExpenseFixed).not.toHaveBeenCalled();
    });

    it("POST marks the session user's imported expense as fixed", async () => {
        const response = await POST(jsonRequest('POST'), ctx);
        expect(service.setImportedExpenseFixed).toHaveBeenCalledWith(expect.anything(), 'user-a', 't1', true);
        expect(await response.json()).toEqual({ isFixed: true });
    });

    it('DELETE takes the mark off', async () => {
        const response = await DELETE(jsonRequest('DELETE'), ctx);
        expect(service.setImportedExpenseFixed).toHaveBeenCalledWith(expect.anything(), 'user-a', 't1', false);
        expect(await response.json()).toEqual({ isFixed: false });
    });

    it('maps missing expenses to 404 and conflicts to 409', async () => {
        service.setImportedExpenseFixed.mockRejectedValueOnce(new NotFoundError('Imported expense not found'));
        expect((await POST(jsonRequest('POST'), ctx)).status).toBe(404);
        service.setImportedExpenseFixed.mockRejectedValueOnce(new ConflictError('Already fixed'));
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(409);
    });
});
