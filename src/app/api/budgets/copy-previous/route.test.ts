import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '@/test/route';

const auth = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/require-user', () => ({
    UnauthorizedError: class UnauthorizedError extends Error {},
    requireCurrentUserId: auth.requireCurrentUserId,
}));
const service = vi.hoisted(() => ({ copyPreviousMonthBudgets: vi.fn() }));
vi.mock('@/modules/budgets/copy-previous', () => service);

import { UnauthorizedError } from '@/lib/auth/require-user';
import { POST } from './route';

beforeEach(() => {
    vi.clearAllMocks();
    auth.requireCurrentUserId.mockResolvedValue('user-a');
});

describe('POST /api/budgets/copy-previous', () => {
    it('rejects anonymous requests', async () => {
        auth.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await POST(jsonRequest('POST', { targetPeriod: '2026-12' }))).status).toBe(401);
        expect(service.copyPreviousMonthBudgets).not.toHaveBeenCalled();
    });

    it("copies the previous month's budgets into the target period", async () => {
        service.copyPreviousMonthBudgets.mockResolvedValue({ copied: 3, skipped: 1 });
        const response = await POST(jsonRequest('POST', { targetPeriod: '2026-12' }));
        expect(service.copyPreviousMonthBudgets).toHaveBeenCalledWith(expect.anything(), 'user-a', '2026-12');
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ copied: 3, skipped: 1 });
    });

    it('rejects periods that are not YYYY-MM', async () => {
        for (const targetPeriod of ['2026-13', '2026-1', '12/2026', undefined]) {
            const response = await POST(jsonRequest('POST', { targetPeriod }));
            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({ error: 'Invalid budget period' });
        }
        expect(service.copyPreviousMonthBudgets).not.toHaveBeenCalled();
    });
});
