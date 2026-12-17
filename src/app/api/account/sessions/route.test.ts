import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ endAllSessions: vi.fn() }));
vi.mock('@/modules/settings/account', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { DELETE } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('DELETE /api/account/sessions', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await DELETE()).status).toBe(401);
        expect(service.endAllSessions).not.toHaveBeenCalled();
    });

    it("ends the session user's sessions", async () => {
        expect((await DELETE()).status).toBe(204);
        expect(service.endAllSessions).toHaveBeenCalledWith(expect.anything(), 'user-a');
    });
});
