import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ addInvestmentSnapshot: vi.fn() }));
vi.mock('@/modules/finance/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'inv1' });

describe('POST /api/investments/[id]/snapshots', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await POST(jsonRequest('POST', {}), ctx)).status).toBe(401);
        expect(service.addInvestmentSnapshot).not.toHaveBeenCalled();
    });

    it("records a valuation on the session user's investment", async () => {
        service.addInvestmentSnapshot.mockResolvedValue({ id: 's1', amountInCents: BigInt(61234) });
        const response = await POST(jsonRequest('POST', { amount: '612,34' }), ctx);
        expect(response.status).toBe(201);
        expect(service.addInvestmentSnapshot).toHaveBeenCalledWith(expect.anything(), 'user-a', 'inv1', {
            amount: '612,34',
        });
        expect(await response.json()).toEqual({ snapshot: { id: 's1', amountInCents: '61234' } });
    });

    it('maps errors to 400 and 404', async () => {
        service.addInvestmentSnapshot.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await POST(jsonRequest('POST', {}), ctx);
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid valuation' });
        service.addInvestmentSnapshot.mockRejectedValueOnce(new NotFoundError('Investment not found'));
        expect((await POST(jsonRequest('POST', {}), ctx)).status).toBe(404);
    });
});
