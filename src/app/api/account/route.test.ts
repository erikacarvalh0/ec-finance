import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const recent = vi.hoisted(() => ({ signedInRecently: vi.fn() }));
vi.mock('@/lib/auth/recent-sign-in', () => recent);
const service = vi.hoisted(() => ({ deleteAccount: vi.fn(), DELETE_ACCOUNT_CONFIRMATION: 'EXCLUIR' }));
vi.mock('@/modules/settings/account', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { DELETE } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
    recent.signedInRecently.mockResolvedValue(true);
});

describe('DELETE /api/account', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await DELETE(jsonRequest('DELETE', { confirmation: 'EXCLUIR' }))).status).toBe(401);
        expect(service.deleteAccount).not.toHaveBeenCalled();
    });

    it('refuses without the typed confirmation', async () => {
        expect((await DELETE(jsonRequest('DELETE', { confirmation: 'excluir conta' }))).status).toBe(400);
        expect((await DELETE(jsonRequest('DELETE', {}))).status).toBe(400);
        expect(service.deleteAccount).not.toHaveBeenCalled();
    });

    it('refuses a session that is not recent', async () => {
        recent.signedInRecently.mockResolvedValue(false);
        expect((await DELETE(jsonRequest('DELETE', { confirmation: 'EXCLUIR' }))).status).toBe(403);
        expect(service.deleteAccount).not.toHaveBeenCalled();
    });

    it("deletes the session user's account", async () => {
        const response = await DELETE(jsonRequest('DELETE', { confirmation: 'EXCLUIR' }));
        expect(response.status).toBe(204);
        expect(service.deleteAccount).toHaveBeenCalledWith(expect.anything(), 'user-a');
    });
});
