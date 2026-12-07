import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    requireCurrentUserId: vi.fn(),
    createExpense: vi.fn(),
    listExpenses: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: { expense: {} } }));

vi.mock('@/lib/auth/require-user', () => ({
    requireCurrentUserId: mocks.requireCurrentUserId,
    UnauthorizedError: class extends Error {},
}));

vi.mock('@/modules/finance/service', () => ({
    createExpense: mocks.createExpense,
    listExpenses: mocks.listExpenses,
}));

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { jsonRequest } from '@/test/route';
import { GET, POST } from './route';

describe('POST /api/expenses missing resources', () => {
    beforeEach(() => {
        mocks.requireCurrentUserId.mockReset();
        mocks.createExpense.mockReset();
        mocks.requireCurrentUserId.mockResolvedValue('owner-a');
    });

    it.each(['Category not found', 'Card not found'])('returns the matching 404 error for %s', async (message) => {
        mocks.createExpense.mockRejectedValue(new NotFoundError(message));
        const request = new Request('http://localhost/api/expenses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ description: 'Groceries', amountInCents: '1250' }),
        });

        const response = await POST(request);

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: message });
    });
});

describe('/api/expenses', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.requireCurrentUserId.mockResolvedValue('owner-a');
    });

    it('rejects anonymous requests', async () => {
        mocks.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}))).status).toBe(401);
        expect(mocks.listExpenses).not.toHaveBeenCalled();
        expect(mocks.createExpense).not.toHaveBeenCalled();
    });

    it("lists the session user's expenses with amounts as strings", async () => {
        mocks.listExpenses.mockResolvedValue([{ id: 'e1', amountInCents: BigInt(15050) }]);
        const response = await GET();
        expect(mocks.listExpenses).toHaveBeenCalledWith(expect.anything(), 'owner-a');
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ expenses: [{ id: 'e1', amountInCents: '15050' }] });
    });

    it('creates an expense and rejects invalid ones', async () => {
        mocks.createExpense.mockResolvedValueOnce({ id: 'e2', amountInCents: BigInt(990) });
        const created = await POST(jsonRequest('POST', { description: 'Café' }));
        expect(created.status).toBe(201);
        expect(mocks.createExpense).toHaveBeenCalledWith(expect.anything(), 'owner-a', { description: 'Café' });
        expect(await created.json()).toEqual({ expense: { id: 'e2', amountInCents: '990' } });

        mocks.createExpense.mockRejectedValueOnce(new ValidationError('bad'));
        const invalid = await POST(jsonRequest('POST', {}));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Invalid expense' });
    });
});
