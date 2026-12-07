import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ listIncomes: vi.fn(), createIncome: vi.fn() }));
vi.mock('@/modules/finance/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { ValidationError } from '@/lib/errors';
import { GET, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('/api/incomes', () => {
    it('rejects anonymous requests without touching data', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}))).status).toBe(401);
        expect(service.listIncomes).not.toHaveBeenCalled();
        expect(service.createIncome).not.toHaveBeenCalled();
    });

    it("lists the session user's incomes with amounts as strings", async () => {
        service.listIncomes.mockResolvedValue([{ id: 'i1', amountInCents: BigInt(800000) }]);
        const response = await GET();
        expect(service.listIncomes).toHaveBeenCalledWith(expect.anything(), 'user-a');
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ incomes: [{ id: 'i1', amountInCents: '800000' }] });
    });

    it('creates an income for the session user', async () => {
        service.createIncome.mockResolvedValue({ id: 'i2', amountInCents: BigInt(1234) });
        const response = await POST(jsonRequest('POST', { description: 'Salário' }));
        expect(service.createIncome).toHaveBeenCalledWith(expect.anything(), 'user-a', { description: 'Salário' });
        expect(response.status).toBe(201);
        expect(await response.json()).toEqual({ income: { id: 'i2', amountInCents: '1234' } });
    });

    it('answers 400 for invalid or malformed input', async () => {
        service.createIncome.mockRejectedValue(new ValidationError('bad'));
        const invalid = await POST(jsonRequest('POST', {}));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid income' });
        expect((await POST(jsonRequest('POST', '{'))).status).toBe(400);
    });
});
