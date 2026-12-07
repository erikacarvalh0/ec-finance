import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ updateProfile: vi.fn() }));
vi.mock('@/modules/settings/profile', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('PATCH /api/settings/profile', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', { name: 'Ana' }))).status).toBe(401);
        expect(service.updateProfile).not.toHaveBeenCalled();
    });

    it("updates the session user's profile", async () => {
        service.updateProfile.mockResolvedValue({ name: 'Ana' });
        const response = await PATCH(jsonRequest('PATCH', { name: 'Ana' }));
        expect(service.updateProfile).toHaveBeenCalledWith(expect.anything(), 'user-a', { name: 'Ana' });
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(await response.json()).toEqual({ profile: { name: 'Ana' } });
    });

    it('requires JSON and rejects invalid names', async () => {
        expect((await PATCH(jsonRequest('PATCH', { name: 'Ana' }, { contentType: 'text/plain' }))).status).toBe(415);
        expect(service.updateProfile).not.toHaveBeenCalled();
        service.updateProfile.mockRejectedValue(new z.ZodError([]));
        const invalid = await PATCH(jsonRequest('PATCH', { name: '' }));
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({ error: 'Nome inválido ou alteração não permitida.' });
    });
});
