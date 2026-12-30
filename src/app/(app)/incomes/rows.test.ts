import { expect, it, vi } from 'vitest';
import { totalIncomes } from './rows';

vi.mock('@/components/IncomeActions', () => ({ IncomeActions: () => null }));

it('totals the incomes of the viewed month, leaving out those not received in it', () => {
    const income = (month?: string) => ({
        amountInCents: BigInt(1000),
        type: 'RECURRING' as const,
        date: new Date('2026-10-05T00:00:00Z'),
        createdAt: new Date('2026-10-05T00:00:00Z'),
        endsOn: null,
        occurrences: month ? [{ dueMonth: new Date(`${month}-01T00:00:00Z`), status: 'CANCELED' as const }] : [],
    });
    expect(totalIncomes([income(), income('2026-11'), income('2026-12')], '2026-12')).toEqual({
        totalInCents: BigInt(2000),
        count: 2,
        left: 1,
    });
});
