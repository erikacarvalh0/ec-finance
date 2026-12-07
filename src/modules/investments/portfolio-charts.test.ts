import { describe, it, expect } from 'vitest';
import { portfolioCharts } from './portfolio-charts';
const date = (s: string) => new Date(s + 'T00:00:00Z');
describe('portfolio charts', () => {
    it('excludes future valuations and distinguishes missing from carried balances', () => {
        const data = portfolioCharts(
            [
                {
                    createdAt: date('2026-01-01'),
                    type: 'Renda Fixa',
                    snapshots: [
                        { recordedAt: date('2026-01-15'), amountInCents: BigInt(100) },
                        { recordedAt: date('2026-04-01'), amountInCents: BigInt(999) },
                    ],
                },
                { createdAt: date('2026-02-01'), snapshots: [] },
            ],
            date('2026-03-15'),
        );
        expect(data.history[0]).toMatchObject({ known: 1, eligible: 1, carried: 0, total: '100' });
        expect(data.history[2]).toMatchObject({ known: 1, eligible: 2, carried: 1, total: '100' });
        expect(data.types).toMatchObject({ known: 1, count: 2, total: '100' });
    });
    it('groups small institutions without losing their balances', () => {
        const data = portfolioCharts(
            Array.from({ length: 8 }, (_, i) => ({
                createdAt: date('2026-01-01'),
                institution: 'Banco ' + i,
                snapshots: [{ recordedAt: date('2026-01-01'), amountInCents: BigInt(100) }],
            })),
            date('2026-01-15'),
        );
        expect(data.institutions.rows).toHaveLength(6);
        expect(data.institutions.rows[5].value).toBe('300');
        expect(data.institutions.total).toBe('800');
    });
});
