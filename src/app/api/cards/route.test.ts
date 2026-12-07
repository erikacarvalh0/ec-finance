import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ listUserCards: vi.fn(), createManualCard: vi.fn() }));
vi.mock('@/modules/cards/service', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { ValidationError } from '@/lib/errors';
import { GET, POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('/api/cards', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await GET()).status).toBe(401);
        expect((await POST(jsonRequest('POST', {}))).status).toBe(401);
        expect(service.listUserCards).not.toHaveBeenCalled();
        expect(service.createManualCard).not.toHaveBeenCalled();
    });

    it("lists the session user's cards without caching", async () => {
        service.listUserCards.mockResolvedValue([{ id: 'c1', name: 'Nubank' }]);
        const response = await GET();
        expect(service.listUserCards).toHaveBeenCalledWith(expect.anything(), 'user-a');
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ cards: [{ id: 'c1', name: 'Nubank' }] });
    });

    it('creates a card, serializing the limit or null', async () => {
        service.createManualCard.mockResolvedValueOnce({ id: 'c1', creditLimitInCents: BigInt(500000) });
        const withLimit = await POST(jsonRequest('POST', { name: 'Nubank' }));
        expect(withLimit.status).toBe(201);
        expect(service.createManualCard).toHaveBeenCalledWith(expect.anything(), 'user-a', { name: 'Nubank' });
        expect(await withLimit.json()).toEqual({ card: { id: 'c1', creditLimitInCents: '500000' } });

        service.createManualCard.mockResolvedValueOnce({ id: 'c2', creditLimitInCents: null });
        expect(await (await POST(jsonRequest('POST', {}))).json()).toEqual({
            card: { id: 'c2', creditLimitInCents: null },
        });
    });

    it('answers 400 for invalid card details', async () => {
        service.createManualCard.mockRejectedValue(new ValidationError('bad'));
        const response = await POST(jsonRequest('POST', {}));
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid card details' });
    });
});
