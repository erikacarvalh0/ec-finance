import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ linkManualCardExpense: vi.fn() }));
vi.mock('@/modules/cards/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError } from '@/lib/errors';
import { PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'e1' });

describe('PATCH /api/expenses/[id]/card-link', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', { transactionId: 't1' }), ctx)).status).toBe(401);
        expect(service.linkManualCardExpense).not.toHaveBeenCalled();
    });

    it('links the expense to a transaction for the session user', async () => {
        const response = await PATCH(jsonRequest('PATCH', { transactionId: ' t1 ' }), ctx);
        expect(service.linkManualCardExpense).toHaveBeenCalledWith(expect.anything(), 'user-a', 'e1', 't1');
        expect(await response.json()).toEqual({ linked: true });
    });

    it('requires a transaction id', async () => {
        const response = await PATCH(jsonRequest('PATCH', { transactionId: '  ' }), ctx);
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid card link' });
        expect(service.linkManualCardExpense).not.toHaveBeenCalled();
    });

    it('answers 409 when the transaction is already linked and 404 when either side is missing', async () => {
        service.linkManualCardExpense.mockRejectedValueOnce(
            new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' }),
        );
        const conflict = await PATCH(jsonRequest('PATCH', { transactionId: 't1' }), ctx);
        expect(conflict.status).toBe(409);
        expect(await conflict.json()).toEqual({ error: 'Transaction already linked' });
        service.linkManualCardExpense.mockRejectedValueOnce(new NotFoundError('Expense not found'));
        expect((await PATCH(jsonRequest('PATCH', { transactionId: 't1' }), ctx)).status).toBe(404);
    });
});
