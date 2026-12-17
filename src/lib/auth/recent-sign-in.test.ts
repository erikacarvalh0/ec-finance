import { expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock('@/lib/auth', () => session);

import { signedInRecently } from './recent-sign-in';

const now = Date.parse('2026-12-21T12:00:00.000Z');

it.each([
    [{ signedInAt: '2026-12-21T11:51:00.000Z' }, true],
    [{ signedInAt: '2026-12-21T11:49:00.000Z' }, false],
    [{ signedInAt: null }, false],
    [null, false],
])('%j → %s', async (value, expected) => {
    session.auth.mockResolvedValue(value);
    expect(await signedInRecently(now)).toBe(expected);
});
