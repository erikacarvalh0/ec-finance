import { describe, expect, it, vi } from 'vitest';
import { getPagedIncomeHistory, incomeHistoryWhere } from './paged-history';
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
        expect(() => incomeHistoryWhere(' ', { archived: false })).toThrow();
    });
    it.each([
        [0, '9', 0, 1],
        [1, '1', 1, 1],
        [25, '1', 1, 1],
        [26, '9', 2, 2],
        [76, '2', 4, 2],
    ])('counts real pages for %i records', async (total, requested, pages, page) => {
        const count = vi.fn().mockResolvedValue(total);
        const findMany = vi.fn().mockResolvedValue([]);
        const db = { income: { count, findMany } } as unknown as Parameters<typeof getPagedIncomeHistory>[0];
        expect(await getPagedIncomeHistory(db, 'owner', { archived: true, page: requested })).toMatchObject({
            total,
            pages,
            page,
        });
        expect(findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                skip: (page - 1) * 25,
                take: 25,
                where: expect.objectContaining({ userId: 'owner', archivedAt: { not: null } }),
            }),
        );
    });
});
