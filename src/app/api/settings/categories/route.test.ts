import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({
    listManagedCategories: vi.fn(),
    manageCategory: vi.fn(),
    CategoryConflict: class CategoryConflict extends Error {},
    CategoryMissing: class CategoryMissing extends Error {},
}));
vi.mock('@/modules/categories/management', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { z } from 'zod';
import { GET, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const prismaError = (code: string) => new Prisma.PrismaClientKnownRequestError('db', { code, clientVersion: 'test' });

describe('/api/settings/categories', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}))).status).toBe(401);
        expect(service.listManagedCategories).not.toHaveBeenCalled();
        expect(service.manageCategory).not.toHaveBeenCalled();
    });

    it("lists the user's categories privately", async () => {
        service.listManagedCategories.mockResolvedValue([{ id: 'cat1', name: 'Mercado' }]);
        const response = await GET();
        expect(service.listManagedCategories).toHaveBeenCalledWith(expect.anything(), 'user-a');
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(await response.json()).toEqual({ categories: [{ id: 'cat1', name: 'Mercado' }] });
    });

    it('applies a category action and returns the updated list', async () => {
        service.manageCategory.mockResolvedValue([{ id: 'cat2', name: 'Lazer' }]);
        const response = await POST(jsonRequest('POST', { action: 'create', name: 'Lazer' }));
        expect(service.manageCategory).toHaveBeenCalledWith(expect.anything(), 'user-a', {
            action: 'create',
            name: 'Lazer',
        });
        expect(await response.json()).toEqual({ categories: [{ id: 'cat2', name: 'Lazer' }] });
    });

    it('requires a JSON content type', async () => {
        const response = await POST(jsonRequest('POST', {}, { contentType: 'text/plain' }));
        expect(response.status).toBe(415);
        expect(service.manageCategory).not.toHaveBeenCalled();
        service.manageCategory.mockResolvedValue([]);
        expect((await POST(jsonRequest('POST', {}, { contentType: 'Application/JSON; charset=utf-8' }))).status).toBe(
            200,
        );
    });

    it.each([
        ['a missing category', new service.CategoryMissing('Categoria não encontrada.'), 404],
        ['a conflicting category', new service.CategoryConflict('Categoria em uso.'), 409],
        ['invalid data', new z.ZodError([]), 400],
        ['a duplicate name', prismaError('P2002'), 409],
        ['a category still referenced', prismaError('P2003'), 409],
        ['a concurrent change', prismaError('P2034'), 409],
    ])('maps %s to %i', async (_label, error, status) => {
        service.manageCategory.mockRejectedValue(error);
        const response = await POST(jsonRequest('POST', {}));
        expect(response.status).toBe(status);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    });

    it('answers 400 for malformed JSON and rethrows unknown errors', async () => {
        expect((await POST(jsonRequest('POST', '{'))).status).toBe(400);
        service.manageCategory.mockRejectedValue(new Error('boom'));
        await expect(POST(jsonRequest('POST', {}))).rejects.toThrow('boom');
    });
});
