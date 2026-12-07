import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ getCardLimitOverview: vi.fn(), configureCardLimit: vi.fn() }));
vi.mock('@/modules/cards/limits', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { GET, PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'c1' });

describe('/api/cards/[id]/limit', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET(jsonRequest('GET'), ctx)).status).toBe(401);
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(401);
        expect(service.getCardLimitOverview).not.toHaveBeenCalled();
        expect(service.configureCardLimit).not.toHaveBeenCalled();
    });

    it('returns the limit estimate with amounts as strings, or null when no limit is set', async () => {
        service.getCardLimitOverview.mockResolvedValueOnce({
            creditLimitInCents: BigInt(500000),
            estimatedUsedInCents: BigInt(120000),
            estimatedAvailableInCents: BigInt(380000),
        });
        const response = await GET(jsonRequest('GET'), ctx);
        expect(service.getCardLimitOverview).toHaveBeenCalledWith(expect.anything(), 'user-a', 'c1');
        expect(await response.json()).toEqual({
            estimate: {
                creditLimitInCents: '500000',
                estimatedUsedInCents: '120000',
                estimatedAvailableInCents: '380000',
            },
        });

        service.getCardLimitOverview.mockResolvedValueOnce(null);
        expect(await (await GET(jsonRequest('GET'), ctx)).json()).toEqual({ estimate: null });
    });

    it('sets or clears the limit', async () => {
        service.configureCardLimit.mockResolvedValueOnce({ creditLimitInCents: BigInt(300000) });
        const set = await PATCH(jsonRequest('PATCH', { creditLimit: '3000,00' }), ctx);
        expect(service.configureCardLimit).toHaveBeenCalledWith(expect.anything(), 'user-a', 'c1', {
            creditLimit: '3000,00',
        });
        expect(await set.json()).toEqual({ creditLimitInCents: '300000' });
        service.configureCardLimit.mockResolvedValueOnce({ creditLimitInCents: null });
        expect(await (await PATCH(jsonRequest('PATCH', {}), ctx)).json()).toEqual({ creditLimitInCents: null });
    });

    it('maps errors to 400 and 404', async () => {
        service.configureCardLimit.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await PATCH(jsonRequest('PATCH', {}), ctx);
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid card limit' });
        service.getCardLimitOverview.mockRejectedValueOnce(new NotFoundError('Card not found'));
        expect((await GET(jsonRequest('GET'), ctx)).status).toBe(404);
    });
});
