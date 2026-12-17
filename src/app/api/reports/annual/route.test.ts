import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const session = vi.hoisted(() => ({ auth: vi.fn() }));
const monthly = vi.hoisted(() => ({ getUserMonthlyCashflowReport: vi.fn() }));
const annual = vi.hoisted(() => ({ summarizeAnnualCashflow: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ enforceRateLimit: vi.fn() }));
vi.mock('@/lib/auth', () => session);
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/modules/reports/monthly', () => monthly);
vi.mock('@/modules/reports/annual', () => annual);
vi.mock('@/modules/reports/csv', async (importActual) => ({
    ...(await importActual<typeof import('@/modules/reports/csv')>()),
    formatAnnualCashflowCsv: () => 'Ano;Resultado\r\n2026;R$ 1,00\r\n',
}));

import { GET } from './route';

const get = (query: string) => GET(new NextRequest(`http://localhost/api/reports/annual${query}`));

beforeEach(() => {
    vi.clearAllMocks();
    session.auth.mockResolvedValue({ user: { id: 'user-a' } });
    monthly.getUserMonthlyCashflowReport.mockResolvedValue([]);
    annual.summarizeAnnualCashflow.mockReturnValue({ year: 2026 });
});

describe('GET /api/reports/annual', () => {
    it('rejects anonymous requests', async () => {
        session.auth.mockResolvedValue(null);
        expect((await get('?from=2025&to=2026')).status).toBe(401);
        expect(monthly.getUserMonthlyCashflowReport).not.toHaveBeenCalled();
    });

    it('rejects missing, malformed or too many years', async () => {
        for (const query of [
            '',
            '?from=26&to=2026',
            '?from=abcd&to=2026',
            '?from=2026&to=2025',
            '?from=2020&to=2026',
        ]) {
            expect((await get(query)).status).toBe(400);
        }
        expect(monthly.getUserMonthlyCashflowReport).not.toHaveBeenCalled();
    });

    it("exports the user's years as a private CSV download with BOM", async () => {
        const response = await get('?from=2025&to=2026');
        expect(monthly.getUserMonthlyCashflowReport).toHaveBeenCalledWith(
            expect.anything(),
            'user-a',
            new Date(Date.UTC(2025, 0, 1)),
            24,
        );
        expect(annual.summarizeAnnualCashflow.mock.calls.map(([year]) => year)).toEqual([2025, 2026]);
        expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
        expect(response.headers.get('Content-Disposition')).toBe(
            'attachment; filename="comparativo-anual-2025-2026.csv"',
        );
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
        const bytes = new Uint8Array(await response.arrayBuffer());
        expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
        expect(new TextDecoder().decode(bytes.slice(3))).toBe('Ano;Resultado\r\n2026;R$ 1,00\r\n');
    });
});
