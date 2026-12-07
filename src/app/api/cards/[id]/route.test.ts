import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const db = vi.hoisted(() => ({ creditCard: { updateMany: vi.fn() } }));
const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ configureCardCycle: vi.fn() }));
vi.mock('@/modules/cards/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { PATCH, PUT } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'c1' });

describe('/api/cards/[id]', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(401);
        expect((await PUT(jsonRequest('PUT', { archived: true }), ctx)).status).toBe(401);
        expect(service.configureCardCycle).not.toHaveBeenCalled();
        expect(db.creditCard.updateMany).not.toHaveBeenCalled();
    });

    it("configures the billing cycle of the session user's card", async () => {
        service.configureCardCycle.mockResolvedValue({ id: 'c1', closingDay: 3, creditLimitInCents: null });
        const response = await PATCH(jsonRequest('PATCH', { closingDay: 3 }), ctx);
        expect(service.configureCardCycle).toHaveBeenCalledWith(expect.anything(), 'user-a', 'c1', { closingDay: 3 });
        expect(await response.json()).toEqual({ card: { id: 'c1', closingDay: 3, creditLimitInCents: null } });
    });

    it('maps cycle errors to 400 and 404', async () => {
        service.configureCardCycle.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await PATCH(jsonRequest('PATCH', {}), ctx);
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid billing cycle' });
        service.configureCardCycle.mockRejectedValueOnce(new NotFoundError('Card not found'));
        expect((await PATCH(jsonRequest('PATCH', {}), ctx)).status).toBe(404);
    });

    it('archives and restores only cards owned by the session user', async () => {
        db.creditCard.updateMany.mockResolvedValue({ count: 1 });
        expect(await (await PUT(jsonRequest('PUT', { archived: true }), ctx)).json()).toEqual({ ok: true });
        expect(db.creditCard.updateMany).toHaveBeenLastCalledWith({
            where: { id: 'c1', userId: 'user-a' },
            data: { archivedAt: expect.any(Date) },
        });
        await PUT(jsonRequest('PUT', { archived: false }), ctx);
        expect(db.creditCard.updateMany).toHaveBeenLastCalledWith({
            where: { id: 'c1', userId: 'user-a' },
            data: { archivedAt: null },
        });
    });

    it('answers 404 for missing cards and 400 for a bad archive body', async () => {
        db.creditCard.updateMany.mockResolvedValue({ count: 0 });
        expect((await PUT(jsonRequest('PUT', { archived: true }), ctx)).status).toBe(404);
        db.creditCard.updateMany.mockClear();
        expect((await PUT(jsonRequest('PUT', { archived: 'no' }), ctx)).status).toBe(400);
        expect(db.creditCard.updateMany).not.toHaveBeenCalled();
    });
});
