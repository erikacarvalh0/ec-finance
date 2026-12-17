import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, routeParams } from '@/test/route';

const session = vi.hoisted(() => ({ auth: vi.fn() }));
const db = vi.hoisted(() => ({
    investment: { findFirst: vi.fn() },
    investmentProjectionAssumption: { findMany: vi.fn(), upsert: vi.fn() },
}));
vi.mock('@/lib/rate-limit', () => ({ enforceRateLimit: vi.fn() }));
vi.mock('@/lib/auth', () => session);
vi.mock('@/lib/prisma', () => ({ prisma: db }));

import { GET, PUT } from './route';

const ctx = routeParams({ id: 'inv1' });
const assumptions = {
    initialBalanceInCents: '100000',
    referenceDate: '2026-12-01',
    expectedRate: 12,
    periodicity: 'ANNUAL',
    rateKind: 'FIXED',
    maturityDate: null,
    reinvestmentAnnualRate: null,
    costsAndTaxes: 'GROSS',
    flows: [],
};

beforeEach(() => {
    vi.clearAllMocks();
    session.auth.mockResolvedValue({ user: { id: 'user-a' } });
    db.investment.findFirst.mockResolvedValue({ id: 'inv1' });
});

describe('/api/investments/[id]/projection-assumptions', () => {
    it('rejects anonymous requests without querying', async () => {
        session.auth.mockResolvedValue(null);
        expect((await GET(jsonRequest('GET'), ctx)).status).toBe(401);
        expect((await PUT(jsonRequest('PUT', { scenario: 'BASE', assumptions }), ctx)).status).toBe(401);
        expect(db.investment.findFirst).not.toHaveBeenCalled();
    });

    it("answers 404 for an investment the user doesn't own", async () => {
        db.investment.findFirst.mockResolvedValue(null);
        expect((await GET(jsonRequest('GET'), ctx)).status).toBe(404);
        expect((await PUT(jsonRequest('PUT', { scenario: 'BASE', assumptions }), ctx)).status).toBe(404);
        expect(db.investment.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 'inv1', userId: 'user-a' } }),
        );
        expect(db.investmentProjectionAssumption.upsert).not.toHaveBeenCalled();
    });

    it('lists saved scenarios scoped to the user', async () => {
        db.investmentProjectionAssumption.findMany.mockResolvedValue([{ scenario: 'BASE', assumptions }]);
        const response = await GET(jsonRequest('GET'), ctx);
        expect(db.investmentProjectionAssumption.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { investmentId: 'inv1', userId: 'user-a' } }),
        );
        expect(await response.json()).toEqual([{ scenario: 'BASE', assumptions }]);
    });

    it('upserts one scenario per investment and user', async () => {
        db.investmentProjectionAssumption.upsert.mockResolvedValue({ scenario: 'BASE' });
        const response = await PUT(jsonRequest('PUT', { scenario: 'BASE', assumptions }), ctx);
        expect(response.status).toBe(200);
        const key = { investmentId: 'inv1', userId: 'user-a', scenario: 'BASE' };
        expect(db.investmentProjectionAssumption.upsert).toHaveBeenCalledWith({
            where: { investmentId_userId_scenario: key },
            create: { ...key, assumptions },
            update: { assumptions },
        });
    });

    it('rejects unknown scenarios, invalid assumptions and malformed JSON', async () => {
        const badScenario = await PUT(jsonRequest('PUT', { scenario: 'WILD', assumptions }), ctx);
        expect(badScenario.status).toBe(400);
        expect(await badScenario.json()).toEqual({ error: 'Premissas inválidas', issues: [] });

        const badAssumptions = await PUT(
            jsonRequest('PUT', { scenario: 'BASE', assumptions: { ...assumptions, expectedRate: -100 } }),
            ctx,
        );
        expect(badAssumptions.status).toBe(400);
        expect((await badAssumptions.json()).issues.length).toBeGreaterThan(0);

        expect((await PUT(jsonRequest('PUT', '{'), ctx)).status).toBe(400);
        expect(db.investmentProjectionAssumption.upsert).not.toHaveBeenCalled();
    });
});
