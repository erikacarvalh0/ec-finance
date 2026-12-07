import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ listInvestments: vi.fn(), createInvestment: vi.fn() }));
vi.mock('@/modules/finance/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { ValidationError } from '@/lib/errors';
import { GET, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('/api/investments', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}))).status).toBe(401);
        expect(service.listInvestments).not.toHaveBeenCalled();
        expect(service.createInvestment).not.toHaveBeenCalled();
    });

    it("lists the session user's investments with snapshot amounts as strings", async () => {
        service.listInvestments.mockResolvedValue([
            { id: 'inv1', name: 'CDB', snapshots: [{ id: 's1', amountInCents: BigInt(61234) }] },
        ]);
        const response = await GET();
        expect(service.listInvestments).toHaveBeenCalledWith(expect.anything(), 'user-a');
        expect(await response.json()).toEqual({
            investments: [{ id: 'inv1', name: 'CDB', snapshots: [{ id: 's1', amountInCents: '61234' }] }],
        });
    });

    it('creates an investment and rejects invalid ones', async () => {
        service.createInvestment.mockResolvedValueOnce({ id: 'inv2', name: 'Tesouro' });
        const created = await POST(jsonRequest('POST', { name: 'Tesouro' }));
        expect(created.status).toBe(201);
        expect(service.createInvestment).toHaveBeenCalledWith(expect.anything(), 'user-a', { name: 'Tesouro' });
        expect(await created.json()).toEqual({ investment: { id: 'inv2', name: 'Tesouro' } });
        service.createInvestment.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await POST(jsonRequest('POST', {}));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid investment' });
    });
});
