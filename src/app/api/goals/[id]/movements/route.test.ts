import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ listGoalMovements: vi.fn(), recordGoalMovement: vi.fn() }));
vi.mock('@/modules/goals/movements', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { GET, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const ctx = routeParams({ id: 'g1' });

describe('/api/goals/[id]/movements', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET(jsonRequest('GET'), ctx)).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}), ctx)).status).toBe(401);
        expect(service.listGoalMovements).not.toHaveBeenCalled();
        expect(service.recordGoalMovement).not.toHaveBeenCalled();
    });

    it("lists and records movements on the session user's goal", async () => {
        service.listGoalMovements.mockResolvedValue([{ id: 'm1', amountInCents: BigInt(10000) }]);
        const list = await GET(jsonRequest('GET'), ctx);
        expect(service.listGoalMovements).toHaveBeenCalledWith(expect.anything(), 'user-a', 'g1');
        expect(await list.json()).toEqual({ movements: [{ id: 'm1', amountInCents: '10000' }] });

        service.recordGoalMovement.mockResolvedValue({ id: 'm2', amountInCents: BigInt(5000) });
        const created = await POST(jsonRequest('POST', { type: 'DEPOSIT' }), ctx);
        expect(created.status).toBe(201);
        expect(service.recordGoalMovement).toHaveBeenCalledWith(expect.anything(), 'user-a', 'g1', { type: 'DEPOSIT' });
        expect(await created.json()).toEqual({ movement: { id: 'm2', amountInCents: '5000' } });
    });

    it("answers 404 for another user's goal and 400 for invalid movements", async () => {
        service.listGoalMovements.mockRejectedValue(new NotFoundError('Goal not found'));
        expect((await GET(jsonRequest('GET'), ctx)).status).toBe(404);
        service.recordGoalMovement.mockRejectedValue(new ValidationError('bad'));
        const invalid = await POST(jsonRequest('POST', {}), ctx);
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid goal movement' });
    });
});
