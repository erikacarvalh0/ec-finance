import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ updateOwnedIncome: vi.fn() }));
vi.mock('@/modules/finance/edit-record', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('PATCH /api/incomes/[id]', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', {}), routeParams({ id: 'i1' }))).status).toBe(401);
        expect(service.updateOwnedIncome).not.toHaveBeenCalled();
    });

    it('updates the income owned by the session user', async () => {
        service.updateOwnedIncome.mockResolvedValue({ id: 'i1', amountInCents: BigInt(500) });
        const response = await PATCH(jsonRequest('PATCH', { amount: '5,00' }), routeParams({ id: 'i1' }));
        expect(service.updateOwnedIncome).toHaveBeenCalledWith(expect.anything(), 'user-a', 'i1', { amount: '5,00' });
        expect(await response.json()).toEqual({ income: { id: 'i1', amountInCents: '500' } });
    });

    it('maps missing records to 404 and invalid updates to 400', async () => {
        service.updateOwnedIncome.mockRejectedValueOnce(new NotFoundError('Income not found'));
        expect((await PATCH(jsonRequest('PATCH', {}), routeParams({ id: 'x' }))).status).toBe(404);
        service.updateOwnedIncome.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await PATCH(jsonRequest('PATCH', {}), routeParams({ id: 'i1' }));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid income update' });
    });
});
