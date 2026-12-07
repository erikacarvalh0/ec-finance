import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ getPreferences: vi.fn(), savePreferences: vi.fn() }));
vi.mock('@/modules/settings/preferences', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { GET, PUT } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('/api/settings/preferences', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await PUT(jsonRequest('PUT', {}))).status).toBe(401);
        expect(service.getPreferences).not.toHaveBeenCalled();
        expect(service.savePreferences).not.toHaveBeenCalled();
    });

    it("reads and saves the session user's preferences", async () => {
        service.getPreferences.mockResolvedValue({ theme: 'light' });
        const read = await GET();
        expect(service.getPreferences).toHaveBeenCalledWith(expect.anything(), 'user-a');
        expect(read.headers.get('Cache-Control')).toBe('private, no-store');
        expect(await read.json()).toEqual({ preferences: { theme: 'light' } });

        service.savePreferences.mockResolvedValue({ theme: 'dark' });
        const saved = await PUT(jsonRequest('PUT', { theme: 'dark' }));
        expect(service.savePreferences).toHaveBeenCalledWith(expect.anything(), 'user-a', { theme: 'dark' });
        expect(await saved.json()).toEqual({ preferences: { theme: 'dark' } });
    });

    it('requires JSON and rejects invalid preferences', async () => {
        expect((await PUT(jsonRequest('PUT', {}, { contentType: '' }))).status).toBe(415);
        expect(service.savePreferences).not.toHaveBeenCalled();
        expect((await PUT(jsonRequest('PUT', '{'))).status).toBe(400);
        service.savePreferences.mockRejectedValue(new z.ZodError([]));
        const invalid = await PUT(jsonRequest('PUT', {}));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Preferências inválidas.' });
    });
});
