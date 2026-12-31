import { describe, expect, it } from 'vitest';
import type { LedgerExpense } from '@/modules/ledger/build';
import { previewFixedExpenses, previewGoals } from './dashboard-previews';

function entry(overrides: Partial<LedgerExpense>): LedgerExpense {
    return {
        key: 'expense:e1:2026-11',
        sourceId: 'e1',
        description: 'Aluguel',
        amountInCents: BigInt(1000),
        effectiveAmountInCents: BigInt(1000),
        status: 'PENDING',
        dueDate: new Date('2026-11-10T00:00:00Z'),
        chargeDate: new Date('2026-11-10T00:00:00Z'),
        categoryId: null,
        source: 'MANUAL',
        paymentMethod: 'PIX',
        fixed: false,
        installmentNumber: 1,
        installmentCount: 1,
        cardId: null,
        invoice: null,
        occurrenceMonth: '2026-11',
        ...overrides,
    };
}

describe('previewFixedExpenses', () => {
    it('totals manual and imported fixed expenses, without cancelled ones', () => {
        const result = previewFixedExpenses([
            entry({ key: 'a', fixed: true, effectiveAmountInCents: BigInt(900) }),
            entry({ key: 'b', fixed: true, source: 'IMPORTED', description: 'Streaming' }),
            entry({ key: 'c', fixed: true, status: 'CANCELED', effectiveAmountInCents: BigInt(0) }),
            entry({ key: 'd' }),
        ]);
        expect(result).toMatchObject({ count: 2, totalInCents: BigInt(1900) });
        expect(result.rows.map((row) => row.key)).toEqual(['a', 'b']);
    });

    it('lists every one of them', () => {
        const expenses = Array.from({ length: 12 }, (_, i) => entry({ key: String(i), fixed: true }));
        expect(previewFixedExpenses(expenses).rows).toHaveLength(12);
    });
});

describe('previewGoals', () => {
    const goal = (id: string, saved: number, deadline?: string) => ({
        id,
        name: id,
        savedInCents: BigInt(saved),
        targetInCents: BigInt(1000),
        deadline: deadline ? new Date(deadline) : null,
    });

    it('totals every goal, uses the linked investments and shows the three closest to completion', () => {
        const result = previewGoals(
            [goal('a', 250), goal('b', 999), goal('c', 0), goal('d', 100)],
            new Map([['b', { savedInCents: BigInt(500) }]]),
        );
        expect(result).toMatchObject({ count: 4, savedInCents: BigInt(850) });
        expect(result.rows.map((row) => [row.id, row.percentage])).toEqual([
            ['b', 50],
            ['a', 25],
            ['d', 10],
        ]);
    });

    it('shows completed goals only after those in progress', () => {
        const ids = (...goals: ReturnType<typeof goal>[]) => previewGoals(goals, new Map()).rows.map((row) => row.id);
        expect(ids(goal('done', 1000), goal('over', 1500), goal('low', 10), goal('high', 990))).toEqual([
            'high',
            'low',
            'done',
        ]);
    });

    it('orders goals with the same percentage by deadline, those without one last', () => {
        const goals = [goal('none', 301), goal('late', 309, '2028-01-01'), goal('soon', 300, '2027-01-01')];
        expect(previewGoals(goals, new Map()).rows.map((row) => row.id)).toEqual(['soon', 'late', 'none']);
    });
});
