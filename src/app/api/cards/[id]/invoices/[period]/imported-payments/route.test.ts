import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ requireCurrentUserId: vi.fn(), matchImportedPayments: vi.fn() }));

vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: mocks.requireCurrentUserId,
}));
vi.mock('@/modules/cards/imported-payments', () => ({ matchImportedPayments: mocks.matchImportedPayments }));

import { UnauthorizedError } from '@/lib/auth/require-user';
import { POST } from './route';

const line = { id: 'nubank-payment:2026-11-20:50000', paidAt: '2026-11-20', amountInCents: '50000' };
const send = () =>
    POST(new Request('http://localhost', { method: 'POST', body: JSON.stringify([line]) }), {
        params: Promise.resolve({ id: 'card-a', period: '2026-12' }),
    });

describe('imported payments API', () => {
    beforeEach(() => vi.clearAllMocks());

    it('requires a session', async () => {
        mocks.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await send()).status).toBe(401);
        expect(mocks.matchImportedPayments).not.toHaveBeenCalled();
    });

    it("compares the payments for the session's user and serializes money", async () => {
        mocks.requireCurrentUserId.mockResolvedValue('user-a');
        mocks.matchImportedPayments.mockResolvedValue({
            period: '2026-11',
            status: 'SETTLES',
            balanceInCents: BigInt(50000),
            payments: [{ ...line, amountInCents: BigInt(50000) }],
        });
        const response = await send();
        expect(mocks.matchImportedPayments).toHaveBeenCalledWith({}, 'user-a', 'card-a', '2026-12', [line]);
        expect(await response.json()).toEqual({
            period: '2026-11',
            status: 'SETTLES',
            balanceInCents: '50000',
            payments: [line],
        });
    });
});
