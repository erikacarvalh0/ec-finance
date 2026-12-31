import { describe, expect, it } from 'vitest';
import { buildLedger, type LedgerAdjustment, type LedgerIncomeSource } from '@/modules/ledger/build';
import { summarizeIncomeMonths } from './overview';

const d = (value: string) => new Date(value + 'T00:00:00.000Z');

function income(id: string, cents: number, date: string, type: LedgerIncomeSource['type'], endsOn?: string) {
    return {
        id,
        description: id,
        amountInCents: BigInt(cents),
        type,
        date: d(date),
        createdAt: d(date),
        endsOn: endsOn ? d(endsOn) : null,
        categoryId: null,
    };
}

// Aug 2025..Jan 2026, as the incomes page sees it in January 2026.
function overview(incomes: LedgerIncomeSource[], incomeAdjustments: LedgerAdjustment[] = []) {
    return summarizeIncomeMonths(
        buildLedger({
            from: d('2025-08-01'),
            count: 6,
            cards: [],
            expenses: [],
            incomes,
            expenseAdjustments: [],
            incomeAdjustments,
            invoicePayments: [],
            today: '2026-12-10',
        }),
    );
}

describe('income overview', () => {
    it('counts a recurring income (a salary too) in every month since its start, until it ends (EN-03)', () => {
        const { summary, charts } = overview([
            income('salary', 500000, '2025-10-05', 'RECURRING'),
            income('rent', 20000, '2025-11-10', 'RECURRING', '2025-12-31'),
            income('sale', 10000, '2025-09-01', 'OTHER'),
        ]);
        expect(charts.months.map((month) => Number(month.cents))).toEqual([0, 10000, 500000, 520000, 520000, 500000]);
        expect(charts.months[0].date).toEqual(d('2025-08-01'));
        expect(summary).toMatchObject({ total: BigInt(500000), count: 1, average: BigInt(341667) });
        expect(summary.variation).toBeCloseTo(-3.846, 2);
        expect(charts.types.map((type) => Number(type.cents))).toEqual([500000, 0]);
    });

    it('counts what was actually received, and nothing for a cancelled month', () => {
        const { summary, charts } = overview(
            [income('salary', 500000, '2025-10-05', 'RECURRING'), income('bonus', 30000, '2026-01-10', 'OTHER')],
            [
                {
                    sourceId: 'salary',
                    dueMonth: d('2026-01-01'),
                    status: 'SETTLED',
                    actualAmountInCents: BigInt(480000),
                },
                { sourceId: 'bonus', dueMonth: d('2026-01-01'), status: 'CANCELED', actualAmountInCents: null },
            ],
        );
        expect(summary.total).toBe(BigInt(480000));
        expect(summary.count).toBe(1);
        expect(charts.types.map((type) => Number(type.cents))).toEqual([480000, 0]);
    });

    it('has no variation without a previous month to compare', () => {
        expect(overview([income('sale', 1000, '2026-01-02', 'OTHER')]).summary).toMatchObject({
            total: BigInt(1000),
            variation: null,
        });
    });
});
