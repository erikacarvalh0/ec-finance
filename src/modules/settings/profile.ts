import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
    PROFILE_NAME_MAX_LENGTH,
    PROFILE_NAME_MIN_LENGTH,
    PROFILE_NAME_TOO_LONG,
    PROFILE_NAME_TOO_SHORT,
} from './profile-validation';

type Database = Pick<PrismaClient, 'user'>;
const select = { name: true, email: true } as const;

export const profileUpdateSchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(PROFILE_NAME_MIN_LENGTH, PROFILE_NAME_TOO_SHORT)
            .max(PROFILE_NAME_MAX_LENGTH, PROFILE_NAME_TOO_LONG),
    })
    .strict();

export async function updateProfile(database: Database, userId: string, input: unknown) {
    if (!userId.trim()) throw new Error('User required');
    const data = profileUpdateSchema.parse(input);
    return database.user.update({ where: { id: userId }, data, select });
}
