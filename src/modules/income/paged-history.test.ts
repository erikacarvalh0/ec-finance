import { describe, expect, it, vi } from 'vitest';
import {
    getPagedIncomeHistory,
    incomeHistoryEntries,
    incomeHistoryWhere,
    totalIncomeEntries,
    type IncomeHistoryRecord,
} from './paged-history';
import { incomesInRangeWhere } from './recurrence';

describe('paged income history', () => {
    it('combines month, search, category and owner filters', () => {
        const where = incomeHistoryWhere('owner', {
            archived: false,
            month: '2026-01',
            search: 'rent',
            categoryId: 'cat',
            type: 'OTHER',
        });
        expect(where).toMatchObject({ userId: 'owner', archivedAt: null, categoryId: 'cat', type: 'OTHER' });
        expect(where.AND).toHaveLength(2);
        expect(where.AND).toEqual(
            // The month keeps salaries and recurring incomes that repeat in it (EN-03).
            expect.arrayContaining([incomesInRangeWhere(new Date('2026-01-01'), new Date('2026-02-01'))]),
        );
    });
    it('rejects a blank owner', () => {
        expect(() => incomeHistoryWhere(' ', { archived: false, month: '2026-01' })).toThrow();
    });
    it.each([
        [0, '9', 0, 1],
        [1, '1', 1, 1],
        [25, '1', 1, 1],
        [26, '9', 2, 2],
        [76, '2', 4, 2],
    ])('counts real pages for %i records', async (total, requested, pages, page) => {
        const income = { type: 'OTHER', date: new Date('2026-01-10'), createdAt: new Date('2026-01-10') };
        const findMany = vi.fn().mockResolvedValue(
            Array.from({ length: total }, (_, index) => ({
                ...income,
                id: String(index),
                amountInCents: BigInt(100),
                occurrences: [],
            })),
        );
        const db = { income: { findMany } } as unknown as Parameters<typeof getPagedIncomeHistory>[0];
        const history = await getPagedIncomeHistory(db, 'owner', { archived: true, month: '2026-01', page: requested });
        expect(history).toMatchObject({ total, pages, page, sum: { count: total, totalInCents: BigInt(total * 100) } });
        expect(history.entries).toHaveLength(Math.max(0, Math.min(25, total - (page - 1) * 25)));
        expect(findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ userId: 'owner', archivedAt: { not: null } }),
            }),
        );
    });
});

describe('incomeHistoryEntries', () => {
    const income = (over: Partial<IncomeHistoryRecord>) =>
        ({
            id: 'salary',
            type: 'RECURRING',
            amountInCents: BigInt(1000),
            date: new Date('2026-10-31T00:00:00Z'),
            createdAt: new Date('2026-10-05T00:00:00Z'),
            endsOn: null,
            occurrences: [],
            ...over,
        }) as IncomeHistoryRecord;
    const occurrence = (month: string, status: 'CANCELED' | 'PENDING' | 'SETTLED', actual: bigint | null = null) => ({
        dueMonth: new Date(`${month}-01T00:00:00Z`),
        status,
        actualAmountInCents: actual,
    });
    const list = (incomes: IncomeHistoryRecord[], month: string, until?: string) =>
        incomeHistoryEntries(incomes, { month, until }).map(
            ({ date, amountInCents }) => `${date.toISOString().slice(0, 10)} ${amountInCents}`,
        );

    it('has one for each month of a recurring income, on that month’s day', () => {
        expect(list([income({})], '2026-01', '2026-12')).toEqual([
            '2026-12-31 1000',
            '2026-11-30 1000',
            '2026-10-31 1000',
        ]);
        expect(list([income({ endsOn: new Date('2026-11-30T00:00:00Z') })], '2026-12')).toEqual([]);
        expect(list([income({ type: 'OTHER' })], '2026-01', '2026-12')).toEqual(['2026-10-31 1000']);
    });

    it('takes the amount that came in, and leaves out of the total what did not', () => {
        const salary = income({
            occurrences: [
                occurrence('2026-10', 'SETTLED', BigInt(1200)),
                occurrence('2026-11', 'CANCELED'),
                occurrence('2026-12', 'PENDING'),
            ],
        });
        const entries = incomeHistoryEntries([salary], { month: '2026-10', until: '2026-12' });
        expect(entries.map(({ status }) => status)).toEqual(['PENDING', 'CANCELED', 'SETTLED']);
        expect(totalIncomeEntries(entries)).toEqual({
            totalInCents: BigInt(2200),
            count: 2,
            left: 1,
            months: ['2026-12', '2026-10'],
        });
    });

    it('goes oldest first in a single month', () => {
        const gift = income({ id: 'gift', type: 'OTHER', date: new Date('2026-12-02T00:00:00Z') });
        expect(list([income({}), gift], '2026-12')).toEqual(['2026-12-02 1000', '2026-12-31 1000']);
    });
});
