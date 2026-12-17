import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ nextAuth: vi.fn((_config: unknown) => ({})) }));
vi.mock('next-auth', () => ({ default: mocks.nextAuth }));
vi.mock('next-auth/providers/google', () => ({ default: {} }));
vi.mock('@auth/prisma-adapter', () => ({ PrismaAdapter: vi.fn() }));
const db = vi.hoisted(() => ({ account: { findUnique: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-real-ip': '203.0.113.7' }) }));
const limit = vi.hoisted(() => ({ allowSignup: vi.fn() }));
vi.mock('@/lib/auth/signup-limit', async (importActual) => ({
    ...(await importActual<typeof import('./auth/signup-limit')>()),
    allowSignup: limit.allowSignup,
}));

afterEach(() => {
    vi.restoreAllMocks();
    mocks.nextAuth.mockClear();
    vi.resetModules();
});

it('replaces the Auth.js error logger without forwarding sensitive error details', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    await import('./auth');
    const config = mocks.nextAuth.mock.calls[0][0] as {
        logger: { error: (error: Error) => void };
    };
    const error = Object.assign(new Error('bank-account=123 token=secret'), {
        cause: { access_token: 'secret', balance: '999' },
    });

    config.logger.error(error);

    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(JSON.parse(errorLog.mock.calls[0][0])).toEqual({
        level: 'error',
        event: 'auth.failure',
        correlationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
});

it('ends a session after 7 days without use, renewed once a day', async () => {
    await import('./auth');
    const config = mocks.nextAuth.mock.calls[0][0] as { session: unknown };
    expect(config.session).toEqual({ strategy: 'database', maxAge: 604800, updateAge: 86400 });
});

it('returns only the user and the expiry as the session', async () => {
    await import('./auth');
    const config = mocks.nextAuth.mock.calls[0][0] as {
        callbacks: { session: (input: { session: unknown; user: unknown }) => unknown };
    };
    const user = { id: 'u1', name: 'Ana', email: 'ana@example.test', image: null, emailVerified: new Date() };
    const expires = '2027-01-16T00:00:00.000Z';

    expect(
        config.callbacks.session({
            session: { id: 's1', sessionToken: 'secret', userId: 'u1', expires, createdAt: new Date(0), user },
            user,
        }),
    ).toEqual({
        user: { id: 'u1', name: 'Ana', email: 'ana@example.test', image: null },
        expires,
        signedInAt: '1970-01-01T00:00:00.000Z',
    });
});

describe('who may sign in', () => {
    const google = { provider: 'google', providerAccountId: 'g-1' };
    const signIn = async (account: unknown = google) => {
        await import('./auth');
        const config = mocks.nextAuth.mock.lastCall?.[0] as {
            callbacks: { signIn: (input: unknown) => Promise<boolean | string> };
        };
        return config.callbacks.signIn({ account, profile: { email: 'ana@example.test', email_verified: true } });
    };

    it('opens an account for anyone below the limit, and explains the limit above it', async () => {
        db.account.findUnique.mockResolvedValue(null);
        limit.allowSignup.mockResolvedValue(true);
        await expect(signIn()).resolves.toBe(true);
        expect(limit.allowSignup).toHaveBeenCalledWith(db, '203.0.113.7', expect.any(String));

        limit.allowSignup.mockResolvedValue(false);
        await expect(signIn()).resolves.toBe('/sign-in?error=SignupLimit');
    });

    it('never counts someone who already has an account', async () => {
        limit.allowSignup.mockReset();
        db.account.findUnique.mockResolvedValue({ userId: 'u1' });
        await expect(signIn()).resolves.toBe(true);
        expect(limit.allowSignup).not.toHaveBeenCalled();
    });

    it('refuses other providers', async () => {
        await expect(signIn(null)).resolves.toBe(false);
    });
});
