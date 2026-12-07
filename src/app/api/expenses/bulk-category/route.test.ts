import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
const db = vi.hoisted(() => ({ category: { findFirst: vi.fn() }, expense: { findMany: vi.fn() } }));
const service = vi.hoisted(() => ({ bulkReclassifyExpenses: vi.fn() }));
vi.mock('@/lib/auth/require-user', () => ({
    requireCurrentUserId: auth.requireCurrentUserId,
    UnauthorizedError: class UnauthorizedError extends Error {},
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/modules/expenses/bulk-category', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const rows = [
    { id: 'e1', description: 'Feira', categoryId: null },
    { id: 'e2', description: 'Padaria', categoryId: 'old' },
];

describe('bulk category authorization', () => {
    it.each([true, false])('rejects anonymous preview=%s', async (preview) => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        const response = await POST(jsonRequest('POST', { ids: ['private'], categoryId: null, preview }));
        expect(response.status).toBe(401);
        expect(db.expense.findMany).not.toHaveBeenCalled();
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });
});

describe('bulk category preview', () => {
    it("previews the user's selected expenses (preview is the default)", async () => {
        db.category.findFirst.mockResolvedValue({ id: 'cat1' });
        db.expense.findMany.mockResolvedValue(rows);
        const response = await POST(jsonRequest('POST', { ids: ['e1', 'e2'], categoryId: 'cat1' }));
        expect(db.category.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 'cat1', userId: 'user-a' } }),
        );
        expect(db.expense.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { userId: 'user-a', id: { in: ['e1', 'e2'] } } }),
        );
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(await response.json()).toEqual({ rows, categoryId: 'cat1' });
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });

    it('skips the category lookup when clearing the category', async () => {
        db.expense.findMany.mockResolvedValue(rows);
        await POST(jsonRequest('POST', { ids: ['e1', 'e2'], categoryId: null }));
        expect(db.category.findFirst).not.toHaveBeenCalled();
    });

    it("answers 404 for another user's category or expenses", async () => {
        db.category.findFirst.mockResolvedValue(null);
        const category = await POST(jsonRequest('POST', { ids: ['e1'], categoryId: 'foreign' }));
        expect(category.status).toBe(404);
        expect(await category.json()).toEqual({ error: 'Category not found' });

        db.expense.findMany.mockResolvedValue([rows[0]]);
        const selection = await POST(jsonRequest('POST', { ids: ['e1', 'foreign'], categoryId: null }));
        expect(selection.status).toBe(404);
        expect(await selection.json()).toEqual({ error: 'Expense selection not found' });
    });
});

describe('bulk category apply', () => {
    it('reclassifies the selection and returns the count', async () => {
        service.bulkReclassifyExpenses.mockResolvedValue(2);
        const response = await POST(jsonRequest('POST', { ids: ['e1', 'e2'], categoryId: 'cat1', preview: false }));
        expect(service.bulkReclassifyExpenses).toHaveBeenCalledWith(expect.anything(), 'user-a', ['e1', 'e2'], 'cat1');
        expect(await response.json()).toEqual({ count: 2 });
    });

    it.each([
        ['an empty selection', { ids: [], categoryId: null }],
        ['duplicate ids', { ids: ['e1', 'e1'], categoryId: null }],
        ['more than 100 ids', { ids: Array.from({ length: 101 }, (_, i) => `e${i}`), categoryId: null }],
        ['unknown fields', { ids: ['e1'], categoryId: null, force: true }],
        ['a missing categoryId', { ids: ['e1'] }],
    ])('rejects %s', async (_label, body) => {
        const response = await POST(jsonRequest('POST', { ...body, preview: false }));
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid selection' });
        expect(service.bulkReclassifyExpenses).not.toHaveBeenCalled();
    });
});
