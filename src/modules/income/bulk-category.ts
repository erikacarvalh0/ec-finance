import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';

/** Moves several incomes to one income category (or none), all or nothing. */
export async function bulkReclassifyIncomes(
    database: Pick<PrismaClient, '$transaction'>,
    userId: string,
    ids: string[],
    categoryId: string | null,
) {
    if (
        !userId.trim() ||
        ids.length < 1 ||
        ids.length > 100 ||
        ids.some((id) => !id.trim()) ||
        new Set(ids).size !== ids.length ||
        (categoryId !== null && !categoryId.trim())
    ) {
        throw new Error('Invalid bulk classification');
    }
    return database.$transaction(async (tx) => {
        if (
            categoryId !== null &&
            !(await tx.category.findFirst({
                where: { id: categoryId, userId, type: 'INCOME' },
                select: { id: true },
            }))
        ) {
            throw new NotFoundError('Category not found');
        }
        const result = await tx.income.updateMany({
            where: { id: { in: ids }, userId },
            data: { categoryId },
        });
        if (result.count !== ids.length) {
            throw new NotFoundError('Income selection not found');
        }
        return result.count;
    });
}
