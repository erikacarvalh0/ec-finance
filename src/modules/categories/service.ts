import type { CategoryType, PrismaClient } from '@prisma/client';
import { ValidationError } from '@/lib/errors';
import { requireRoom } from '@/lib/account-limits';

type CategoryDatabase = Pick<PrismaClient, 'category'>;

function requireOwnerId(userId: string) {
    if (!userId.trim()) {
        throw new Error('Authenticated user ID is required');
    }
}

export async function listCategories(database: CategoryDatabase, userId: string, type: CategoryType = 'EXPENSE') {
    requireOwnerId(userId);

    return database.category.findMany({
        where: {
            userId,
            type,
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
            id: true,
            name: true,
            color: true,
        },
    });
}

export async function createCategory(database: CategoryDatabase, userId: string, name: string) {
    requireOwnerId(userId);

    const normalizedName = name.trim();

    if (normalizedName.length < 1 || normalizedName.length > 100) {
        throw new ValidationError('Category name must contain between 1 and 100 characters');
    }

    await requireRoom(database, userId, 'category');
    return database.category.create({
        data: {
            userId,
            name: normalizedName,
        },
        select: {
            id: true,
            name: true,
        },
    });
}
