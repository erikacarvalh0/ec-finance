import { afterEach, describe, expect, it, vi } from 'vitest';

const handlers = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/auth', () => ({ handlers }));

import { GET, POST } from './route';

afterEach(() => vi.restoreAllMocks());

const request = () => new Request('http://localhost/api/auth/session') as never;

describe('/api/auth/[...nextauth]', () => {
    it.each([
        ['GET', GET, handlers.GET],
        ['POST', POST, handlers.POST],
    ] as const)('delegates %s to Auth.js and tags the response with a correlation id', async (_m, route, handler) => {
        handler.mockResolvedValue(Response.json({ user: null }, { status: 200 }));
        const response = await route(request());
        expect(handler).toHaveBeenCalledOnce();
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ user: null });
        expect(response.headers.get('x-correlation-id')).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('turns an Auth.js failure into a generic 500 without leaking the error', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        handlers.GET.mockRejectedValue(new Error('adapter secret token=abc'));
        const response = await GET(request());
        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'Authentication unavailable' });
        expect(log.mock.calls.flat().join(' ')).not.toContain('token=abc');
    });
});
