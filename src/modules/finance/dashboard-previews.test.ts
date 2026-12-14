import { describe, expect, it } from 'vitest';
import type { LedgerExpense } from '@/modules/ledger/build';
import { previewFixedExpenses, summarizeCardPurchases } from './dashboard-previews';

function entry(overrides: Partial<LedgerExpense>): LedgerExpense {
    return {
        key: 'expense:e1:2026-11',
        sourceId: 'e1',
        description: 'Aluguel',
        amountInCents: BigInt(1000),
        effectiveAmountInCents: BigInt(1000),
        status: 'PENDING',
        dueDate: new Date('2026-11-10T00:00:00Z'),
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
});

describe('summarizeCardPurchases', () => {
    it('groups purchases paid through invoices by card', () => {
        const invoice = (cardId: string) => ({
            cardId,
            period: '2026-11',
            purchasedOn: new Date('2026-10-20T00:00:00Z'),
        });
        const result = summarizeCardPurchases(
            [
                entry({ key: 'a', cardId: 'card-1', invoice: invoice('card-1'), effectiveAmountInCents: BigInt(2000) }),
                entry({ key: 'b', cardId: 'card-1', invoice: invoice('card-1'), source: 'IMPORTED' }),
                entry({ key: 'c', cardId: 'card-2', invoice: invoice('card-2'), effectiveAmountInCents: BigInt(500) }),
                entry({ key: 'd' }),
            ],
            [
                { id: 'card-1', name: 'Nubank' },
                { id: 'card-2', name: 'Inter' },
            ],
        );
        expect(result).toMatchObject({ total: BigInt(3500), count: 3, cardCount: 2 });
        expect(result.rows[0]).toMatchObject({ name: 'Nubank', total: BigInt(3000) });
    });
});
