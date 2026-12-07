import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ listFinancialGoals: vi.fn(), createFinancialGoal: vi.fn() }));
vi.mock('@/modules/goals/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { ValidationError } from '@/lib/errors';
import { GET, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const goal = { id: 'g1', name: 'Viagem', targetInCents: BigInt(1000000), savedInCents: BigInt(250000) };
const serialized = { id: 'g1', name: 'Viagem', targetInCents: '1000000', savedInCents: '250000' };

describe('/api/goals', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}))).status).toBe(401);
        expect(service.listFinancialGoals).not.toHaveBeenCalled();
        expect(service.createFinancialGoal).not.toHaveBeenCalled();
    });

    it("lists the session user's goals with amounts as strings", async () => {
        service.listFinancialGoals.mockResolvedValue([goal]);
        const response = await GET();
        expect(service.listFinancialGoals).toHaveBeenCalledWith(expect.anything(), 'user-a');
        expect(await response.json()).toEqual({ goals: [serialized] });
    });

    it('creates a goal and rejects invalid ones', async () => {
        service.createFinancialGoal.mockResolvedValueOnce(goal);
        const created = await POST(jsonRequest('POST', { name: 'Viagem' }));
        expect(created.status).toBe(201);
        expect(service.createFinancialGoal).toHaveBeenCalledWith(expect.anything(), 'user-a', { name: 'Viagem' });
        expect(await created.json()).toEqual({ goal: serialized });
        service.createFinancialGoal.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await POST(jsonRequest('POST', {}));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid financial goal' });
    });
});
