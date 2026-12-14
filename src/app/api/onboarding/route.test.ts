import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ recordOnboardingVisit: vi.fn() }));
vi.mock('@/modules/onboarding/progress', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('POST /api/onboarding', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await POST(jsonRequest('POST', { pathname: '/cards' }))).status).toBe(401);
        expect(service.recordOnboardingVisit).not.toHaveBeenCalled();
    });

    it("records the session user's visit and answers with the checklist", async () => {
        service.recordOnboardingVisit.mockResolvedValue(null);
        const response = await POST(jsonRequest('POST', { pathname: '/cards' }));
        expect(service.recordOnboardingVisit).toHaveBeenCalledWith(expect.anything(), 'user-a', '/cards');
        expect(await response.json()).toEqual({ steps: null });
    });

    it('rejects a pathname that is not a path', async () => {
        expect((await POST(jsonRequest('POST', { pathname: 'https://example.com' }))).status).toBe(400);
        expect(service.recordOnboardingVisit).not.toHaveBeenCalled();
    });
});
