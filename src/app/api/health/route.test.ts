import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ $queryRaw: vi.fn() }));
const readiness = vi.hoisted(() => ({ checkReadiness: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/modules/health/readiness', () => readiness);

import { GET } from './route';

beforeEach(() => vi.clearAllMocks());

describe('GET /api/health', () => {
    it('reports readiness with its status code and no caching', async () => {
        readiness.checkReadiness.mockResolvedValue({ ready: true, status: 200 });
        const response = await GET();
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ ready: true });
    });

    it('answers 503 when the database is not ready, and probes it through the check', async () => {
        readiness.checkReadiness.mockImplementation(async (probe: () => Promise<unknown>) => {
            await probe();
            return { ready: false, status: 503 };
        });
        const response = await GET();
        expect(db.$queryRaw).toHaveBeenCalledOnce();
        expect(response.status).toBe(503);
        expect(await response.json()).toEqual({ ready: false });
    });
});
