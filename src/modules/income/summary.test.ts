import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { getIncomeSummary, summarizeIncomes } from './summary';

const now = new Date('2026-01-15T12:00:00Z');
const entry = (
    amount: number,
    date: string | null,
    created = '2026-01-01',
    type: 'SALARY' | 'RECURRING' | 'OTHER' = 'OTHER',
    endsOn: string | null = null,
) => ({
    amountInCents: BigInt(amount),
    date: date ? new Date(date) : null,
    createdAt: new Date(created),
    type,
    endsOn: endsOn ? new Date(endsOn) : null,
});

describe('income summary', () => {
    it('uses recorded dates, includes zero months and crosses year boundaries', () => {
        expect(
            summarizeIncomes(
                [
                    entry(12000, '2026-01-01'),
                    entry(6000, null),
                    entry(9000, '2025-12-31'),
                    entry(1000, '2025-07-31'),
                    entry(1000, '2026-02-01'),
                ],
                now,
            ),
        ).toEqual({ total: BigInt(18000), average: BigInt(4500), variation: 100, count: 2 });
    });

    it('counts a salary or recurring income in every month since its start, until it ends (EN-03)', () => {
        // A salary from October counts in November, December and January; one that ended in November stops there.
        const summary = summarizeIncomes(
            [
                entry(500000, '2025-10-05', '2025-10-05', 'SALARY'),
                entry(20000, '2025-11-10', '2025-11-10', 'RECURRING', '2025-12-31'),
                entry(10000, '2025-09-01', '2025-09-01', 'OTHER'),
            ],
            now,
        );
        expect(summary.total).toBe(BigInt(500000));
        expect(summary.count).toBe(1);
        // Months Aug..Jan: 0, 10000, 500000, 520000, 520000, 500000.
        expect(summary.average).toBe(BigInt(341667));
        expect(summary.variation).toBeCloseTo(-3.846, 2);
    });

    it('handles empty periods and negative variation', () => {
        expect(summarizeIncomes([], now)).toEqual({ total: BigInt(0), average: BigInt(0), variation: null, count: 0 });
        expect(summarizeIncomes([entry(100, '2025-12-01')], now).variation).toBe(-100);
    });

    it('queries the authenticated owner without history pagination', async () => {
        const findMany = vi.fn().mockResolvedValue(Array.from({ length: 25 }, () => entry(100, null)));
        const database = { income: { findMany } } as unknown as Pick<PrismaClient, 'income'>;
        expect((await getIncomeSummary(database, 'owner', now)).count).toBe(25);
        expect(findMany).toHaveBeenCalledWith({
            where: {
                userId: 'owner',
                archivedAt: null,
                AND: [
                    {
                        OR: [
                            { date: { lt: new Date('2026-02-01') } },
                            { date: null, createdAt: { lt: new Date('2026-02-01') } },
                        ],
                    },
                    {
                        OR: [
                            {
                                type: { in: ['SALARY', 'RECURRING'] },
                                OR: [{ endsOn: null }, { endsOn: { gte: new Date('2025-08-01') } }],
                            },
                            { date: { gte: new Date('2025-08-01') } },
                            { date: null, createdAt: { gte: new Date('2025-08-01') } },
                        ],
                    },
                ],
            },
            select: { amountInCents: true, date: true, createdAt: true, type: true, endsOn: true },
        });
        await expect(getIncomeSummary(database, '', now)).rejects.toThrow();
    });
});
