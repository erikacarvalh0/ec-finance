import { beforeEach, describe, expect, it, vi } from 'vitest';
import { auth } from '@/lib/auth';
import { requireCurrentUserId, requirePageUser, UnauthorizedError } from './require-user';

vi.mock('@/lib/auth', () => ({
    auth: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
const limit = vi.hoisted(() => ({ enforceRateLimit: vi.fn() }));
vi.mock('@/lib/rate-limit', () => limit);
vi.mock('next/navigation', () => ({
    redirect: vi.fn((path: string) => {
        throw new Error(`redirect:${path}`);
    }),
}));

const mockedAuth = auth as unknown as ReturnType<typeof vi.fn>;

describe('requireCurrentUserId', () => {
    beforeEach(() => {
        mockedAuth.mockReset();
    });

    it('returns the authenticated user ID', async () => {
        mockedAuth.mockResolvedValue({
            user: {
                id: 'owner-123',
            },
        });

        await expect(requireCurrentUserId()).resolves.toBe('owner-123');
        expect(limit.enforceRateLimit).toHaveBeenCalledWith(expect.anything(), 'owner-123', 'api');
    });

    it('rejects an unauthenticated session', async () => {
        mockedAuth.mockResolvedValue(null);

        await expect(requireCurrentUserId()).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it('rejects sessions without an ID', async () => {
        mockedAuth.mockResolvedValue({
            user: {
                id: '',
            },
        });

        await expect(requireCurrentUserId()).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it('rejects whitespace-only session IDs', async () => {
        mockedAuth.mockResolvedValue({
            user: {
                id: '   ',
            },
        });

        await expect(requireCurrentUserId()).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it.each([undefined, null, 123, true, {}, []])('rejects a non-string session ID: %j', async (id) => {
        mockedAuth.mockResolvedValue({ user: { id } });

        await expect(requireCurrentUserId()).rejects.toBeInstanceOf(UnauthorizedError);
    });
});

describe('requirePageUser', () => {
    beforeEach(() => {
        mockedAuth.mockReset();
    });

    it('returns the signed-in user', async () => {
        mockedAuth.mockResolvedValue({ user: { id: 'owner-123', name: 'Ana', email: 'ana@example.test' } });
        await expect(requirePageUser()).resolves.toEqual({ id: 'owner-123', name: 'Ana', email: 'ana@example.test' });
    });

    it.each([null, { user: {} }, { user: { id: '  ' } }])(
        'redirects to sign-in without a user (%o)',
        async (session) => {
            mockedAuth.mockResolvedValue(session);
            await expect(requirePageUser()).rejects.toThrow('redirect:/sign-in');
        },
    );
});
