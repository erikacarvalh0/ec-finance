import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const session = vi.hoisted(() => ({ auth: vi.fn() }));
const db = vi.hoisted(() => ({ category: { findFirst: vi.fn() } }));
const monthly = vi.hoisted(() => ({ getUserMonthlyCashflowReport: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ enforceRateLimit: vi.fn() }));
vi.mock('@/lib/auth', () => session);
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/modules/reports/monthly', () => monthly);
vi.mock('@/modules/reports/csv', async (importActual) => ({
    ...(await importActual<typeof import('@/modules/reports/csv')>()),
    formatCashflowCsv: () => 'period,net\r\n',
}));

import { GET } from './route';

const get = (query: string) => GET(new NextRequest(`http://localhost/api/reports/cashflow${query}`));

beforeEach(() => {
    vi.clearAllMocks();
    session.auth.mockResolvedValue({ user: { id: 'user-a' } });
    monthly.getUserMonthlyCashflowReport.mockResolvedValue([]);
});

describe('GET /api/reports/cashflow', () => {
    it('rejects anonymous requests and malformed periods', async () => {
        session.auth.mockResolvedValueOnce(null);
        expect((await get('?from=2026-12&to=2026-12')).status).toBe(401);
        expect((await get('')).status).toBe(400);
        expect((await get('?from=2026-13&to=2026-12')).status).toBe(400);
        expect((await get('?from=2026-12&to=2026-01')).status).toBe(400);
        expect((await get('?from=2025-01&to=2026-12')).status).toBe(400);
        expect(monthly.getUserMonthlyCashflowReport).not.toHaveBeenCalled();
    });

    it("exports the applied months of the user's cashflow as CSV", async () => {
        const response = await get('?from=2026-07&to=2026-12');
        expect(monthly.getUserMonthlyCashflowReport).toHaveBeenCalledWith(
            expect.anything(),
            'user-a',
            new Date(Date.UTC(2026, 6, 1)),
            6,
            undefined,
        );
        expect(response.headers.get('Content-Disposition')).toBe(
            'attachment; filename="relatorio-2026-07-a-2026-12.csv"',
        );
        expect((await get('?from=2026-12&to=2026-12')).headers.get('Content-Disposition')).toBe(
            'attachment; filename="relatorio-2026-12.csv"',
        );
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(await response.text()).toContain('period,net');
    });

    it('filters by a category the user owns, or by uncategorized without a lookup', async () => {
        db.category.findFirst.mockResolvedValue({ id: 'cat1' });
        await get('?from=2026-12&to=2026-12&category=cat1');
        expect(db.category.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 'cat1', userId: 'user-a' } }),
        );
        expect(monthly.getUserMonthlyCashflowReport).toHaveBeenLastCalledWith(
            expect.anything(),
            'user-a',
            expect.any(Date),
            1,
            'cat1',
        );

        db.category.findFirst.mockClear();
        await get('?from=2026-12&to=2026-12&category=uncategorized');
        expect(db.category.findFirst).not.toHaveBeenCalled();
        expect(monthly.getUserMonthlyCashflowReport).toHaveBeenLastCalledWith(
            expect.anything(),
            'user-a',
            expect.any(Date),
            1,
            'uncategorized',
        );
    });

    it("answers 404 for another user's category", async () => {
        db.category.findFirst.mockResolvedValue(null);
        const response = await get('?from=2026-12&to=2026-12&category=foreign');
        expect(response.status).toBe(404);
        expect(monthly.getUserMonthlyCashflowReport).not.toHaveBeenCalled();
    });
});
