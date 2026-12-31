import type { LedgerExpense } from '@/modules/ledger/build';
import { describe, expect, it } from 'vitest';
import { fakeLedgerDatabase } from '@/modules/ledger/testing';
import { listExpenseTableRecords, mapExpenseTableRow } from './table-history';

const d = (value: string) => new Date(value + 'T00:00:00.000Z');
const manual = (id: string, overrides: Record<string, unknown> = {}) => ({
    id,
    description: 'Mercado ' + id,
    amountInCents: BigInt(1000),
    paymentMethod: 'PIX',
    type: 'VARIABLE',
    date: d('2026-11-10'),
    createdAt: d('2026-11-10'),
    installments: 1,
    endsOn: null,
    cardId: null,
    categoryId: null,
    source: 'MANUAL',
    ...overrides,
});

function database() {
    return fakeLedgerDatabase({
        creditCard: [{ id: 'c1', closingDay: 5, dueDay: 15 }],
        expense: [
            manual('pix'),
            manual('card', { paymentMethod: 'CREDIT', cardId: 'c1', date: d('2026-10-20') }),
            manual('t1', {
                description: 'FARMACIA',
                amountInCents: BigInt(2500),
                paymentMethod: 'CREDIT',
                cardId: 'c1',
                date: d('2026-10-21'),
                categoryId: 'health',
                source: 'IMPORTED',
            }),
        ],
    });
}

describe('expense history table', () => {
    it('lists the month’s ledger entries, imported card purchases included', async () => {
        const db = database();
        // The manual records are loaded for their actions (the same fake findMany returns them).
        const records = await listExpenseTableRecords(db, 'owner', { month: '2026-11' });
        expect(records.map((record) => record.entry.key).sort()).toEqual([
            'expense:card:2026-11',
            'expense:pix:2026-11',
            'expense:t1:2026-11',
        ]);
        // Imported purchases are expenses with their own record (and actions) too.
        const imported = records.find((record) => record.entry.source === 'IMPORTED')!;
        expect(imported.expense?.id).toBe('t1');
        expect(mapExpenseTableRow(imported.entry, '2026-11', '').imported).toBe(true);
        // Counted on the invoice's due date, with the purchase's own date beside it.
        expect(mapExpenseTableRow(imported.entry, '2026-11', '')).toMatchObject({
            date: '15/11/2026',
            purchaseDate: '21/10/2026',
        });
    });

    it('applies the page filters to every entry', async () => {
        const db = database();
        const credit = await listExpenseTableRecords(db, 'owner', { month: '2026-11', paymentMethod: 'CREDIT' });
        expect(credit).toHaveLength(2);
        const searched = await listExpenseTableRecords(db, 'owner', { month: '2026-11', search: 'farm' });
        expect(searched.map((record) => record.entry.sourceId)).toEqual(['t1']);
        const narrowed = await listExpenseTableRecords(db, 'owner', { month: '2026-11' }, { ids: ['pix'] });
        expect(narrowed.map((record) => record.entry.sourceId)).toEqual(['pix']);
    });

    const entry: LedgerExpense = {
        key: 'expense:e1:2026-11',
        sourceId: 'e1',
        description: 'Curso',
        amountInCents: BigInt(500),
        effectiveAmountInCents: BigInt(400),
        status: 'SETTLED',
        dueDate: d('2026-11-15'),
        chargeDate: d('2026-11-15'),
        categoryId: null,
        source: 'MANUAL',
        paymentMethod: 'PIX',
        fixed: false,
        installmentNumber: 2,
        installmentCount: 3,
        cardId: null,
        invoice: null,
        occurrenceMonth: '2026-11',
    };

    it('formats a row, with the settled amount once paid', () => {
        const row = mapExpenseTableRow(entry, '2026-11', 'Educação');
        expect(row).toMatchObject({ date: '15/11/2026', installments: '2/3', status: 'Paga', category: 'Educação' });
        expect(row.amount).toContain('4,00');
    });

    it('shows the installment printed on the invoice for an imported purchase', () => {
        const imported = { ...entry, source: 'IMPORTED' as const, installmentNumber: 1, installmentCount: 1 };
        const installments = (description: string, more: Partial<LedgerExpense> = {}) =>
            mapExpenseTableRow({ ...imported, description, ...more }, '2026-11', 'Looks').installments;
        expect(installments('Sunglass - Parcela 6/10')).toBe('6/10');
        expect(installments('Mercado')).toBe('1/1');
        expect(installments('Curso - Parcela 6/10', { source: 'MANUAL' })).toBe('1/1');
    });
});
