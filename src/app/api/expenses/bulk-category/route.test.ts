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
vi.mock('@/modules/expenses/bulk-category', async (original) => ({ ...(await original<object>()), ...service }));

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
        const response = await POST(jsonRequest('POST', { items: [{ id: 'private' }], categoryId: null }));
        expect(response.status).toBe(401);
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });
});

describe('bulk category apply', () => {
    it('reclassifies the selection and returns the count', async () => {
        service.bulkReclassifyExpenses.mockResolvedValue(2);
        const input = {
            items: [{ id: 'e1', from: { month: '2026-12', chargeMonth: '2026-11' } }, { id: 'e2' }],
            categoryId: 'cat1',
        };
        const response = await POST(jsonRequest('POST', input));
        expect(service.bulkReclassifyExpenses).toHaveBeenCalledWith(expect.anything(), 'user-a', input);
        expect(await response.json()).toEqual({ count: 2 });
    });

    it("answers 404 for another user's category or expenses", async () => {
        service.bulkReclassifyExpenses.mockRejectedValue(new NotFoundError('Category not found'));
        const response = await POST(jsonRequest('POST', { items: [{ id: 'e1' }], categoryId: 'foreign' }));
        expect(response.status).toBe(404);
    });

    it.each([
        ['an empty selection', { items: [], categoryId: null }],
        ['duplicate ids', { items: [{ id: 'e1' }, { id: 'e1' }], categoryId: null }],
        ['more than 100 ids', { items: Array.from({ length: 101 }, (_, i) => ({ id: `e${i}` })), categoryId: null }],
        [
            'a month before the charge',
            { items: [{ id: 'e1', from: { month: '2026-10', chargeMonth: '2026-11' } }], categoryId: null },
        ],
        ['unknown fields', { items: [{ id: 'e1' }], categoryId: null, preview: false }],
        ['a missing categoryId', { items: [{ id: 'e1' }] }],
    ])('rejects %s', async (_label, body) => {
        const response = await POST(jsonRequest('POST', body));
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid selection' });
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });
});
