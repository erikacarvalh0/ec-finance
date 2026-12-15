import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
const db = vi.hoisted(() => ({}));
const service = vi.hoisted(() => ({ bulkReclassifyExpenses: vi.fn() }));
vi.mock('@/lib/auth/require-user', () => ({
    requireCurrentUserId: auth.requireCurrentUserId,
    UnauthorizedError: class UnauthorizedError extends Error {},
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/modules/expenses/bulk-category', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError } from '@/lib/errors';
import { POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('bulk category authorization', () => {
    it('rejects an anonymous request', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        const response = await POST(jsonRequest('POST', { ids: ['private'], categoryId: null }));
        expect(response.status).toBe(401);
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });
});

describe('bulk category apply', () => {
    it('reclassifies the selection and returns the count', async () => {
        service.bulkReclassifyExpenses.mockResolvedValue(2);
        const response = await POST(jsonRequest('POST', { ids: ['e1', 'e2'], categoryId: 'cat1' }));
        expect(service.bulkReclassifyExpenses).toHaveBeenCalledWith(expect.anything(), 'user-a', ['e1', 'e2'], 'cat1');
        expect(await response.json()).toEqual({ count: 2 });
    });

    it("answers 404 for another user's category or expenses", async () => {
        service.bulkReclassifyExpenses.mockRejectedValue(new NotFoundError('Category not found'));
        const response = await POST(jsonRequest('POST', { ids: ['e1'], categoryId: 'foreign' }));
        expect(response.status).toBe(404);
    });

    it.each([
        ['an empty selection', { ids: [], categoryId: null }],
        ['duplicate ids', { ids: ['e1', 'e1'], categoryId: null }],
        ['more than 100 ids', { ids: Array.from({ length: 101 }, (_, i) => `e${i}`), categoryId: null }],
        ['unknown fields', { ids: ['e1'], categoryId: null, preview: false }],
        ['a missing categoryId', { ids: ['e1'] }],
    ])('rejects %s', async (_label, body) => {
        const response = await POST(jsonRequest('POST', body));
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid selection' });
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });
});
