import type { CategoryType, PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';

/** Refuses a category that is missing, of another type or of another user. */
export async function requireOwnedCategory(
    database: Pick<PrismaClient, 'category'>,
    userId: string,
    categoryId: string,
    type: CategoryType,
) {
    const category = await database.category.findFirst({
        where: { id: categoryId, userId, type },
        select: { id: true },
    });
    if (!category) throw new NotFoundError('Category not found');
}
