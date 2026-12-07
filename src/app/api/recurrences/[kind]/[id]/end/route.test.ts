import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ endOwnedRecurrence: vi.fn() }));
vi.mock('@/modules/finance/end-recurrence', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { NotFoundError } from '@/lib/errors';
import { PATCH } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

const body = { endsOn: '2026-12-31' };

describe('PATCH /api/recurrences/[kind]/[id]/end', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await PATCH(jsonRequest('PATCH', body), routeParams({ kind: 'expense', id: 'r1' }))).status).toBe(401);
        expect(service.endOwnedRecurrence).not.toHaveBeenCalled();
    });

    it.each(['expense', 'income'])('ends a recurring %s owned by the session user', async (kind) => {
        const response = await PATCH(jsonRequest('PATCH', body), routeParams({ kind, id: 'r1' }));
        expect(service.endOwnedRecurrence).toHaveBeenCalledWith(expect.anything(), 'user-a', kind, 'r1', '2026-12-31');
        expect(await response.json()).toEqual(body);
    });

    it('rejects unknown kinds and invalid dates before reaching the service', async () => {
        const badKind = await PATCH(jsonRequest('PATCH', body), routeParams({ kind: 'goal', id: 'r1' }));
        expect(badKind.status).toBe(400);
        expect(await badKind.json()).toEqual({ error: 'Invalid source type' });
        const badDate = await PATCH(
            jsonRequest('PATCH', { endsOn: '31/12/2026' }),
            routeParams({ kind: 'income', id: 'r1' }),
        );
        expect(badDate.status).toBe(400);
        expect(await badDate.json()).toEqual({ error: 'Invalid recurrence end date' });
        expect(service.endOwnedRecurrence).not.toHaveBeenCalled();
    });

    it('answers 404 when the recurrence is not found', async () => {
        service.endOwnedRecurrence.mockRejectedValue(new NotFoundError('Recurrence not found'));
        expect((await PATCH(jsonRequest('PATCH', body), routeParams({ kind: 'expense', id: 'x' }))).status).toBe(404);
    });
});
