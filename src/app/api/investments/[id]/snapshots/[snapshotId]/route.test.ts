import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ correctInvestmentSnapshot: vi.fn(), deleteInvestmentSnapshot: vi.fn() }));
vi.mock('@/modules/investments/snapshot-corrections', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { DELETE, PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'inv1', snapshotId: 's1' });

describe('/api/investments/[id]/snapshots/[snapshotId]', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(401);
        expect((await DELETE(jsonRequest('DELETE'), ctx)).status).toBe(401);
        expect(service.correctInvestmentSnapshot).not.toHaveBeenCalled();
        expect(service.deleteInvestmentSnapshot).not.toHaveBeenCalled();
    });

    it('corrects a valuation and returns only its id, amount and date', async () => {
        service.correctInvestmentSnapshot.mockResolvedValue({
            id: 's1',
            investmentId: 'inv1',
            amountInCents: BigInt(70000),
            recordedAt: new Date('2026-02-15T12:00:00Z'),
        });
        const response = await PATCH(jsonRequest('PATCH', { amount: '700,00' }), ctx);
        expect(service.correctInvestmentSnapshot).toHaveBeenCalledWith(expect.anything(), 'user-a', 'inv1', 's1', {
            amount: '700,00',
        });
        expect(await response.json()).toEqual({
            snapshot: { id: 's1', amountInCents: '70000', recordedAt: '2026-02-15' },
        });
    });

    it('deletes a valuation', async () => {
        const response = await DELETE(jsonRequest('DELETE'), ctx);
        expect(response.status).toBe(204);
        expect(service.deleteInvestmentSnapshot).toHaveBeenCalledWith(expect.anything(), 'user-a', 'inv1', 's1');
    });

    it('answers "Snapshot not found" for missing valuations and 400 for invalid corrections', async () => {
        service.deleteInvestmentSnapshot.mockRejectedValue(new NotFoundError('whatever'));
        const missing = await DELETE(jsonRequest('DELETE'), ctx);
        expect(missing.status).toBe(404);
        expect(await missing.json()).toEqual({ error: 'Snapshot not found' });
        service.correctInvestmentSnapshot.mockRejectedValue(new ValidationError('bad'));
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(400);
    });
});
