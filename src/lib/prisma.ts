import { PrismaClient } from '@prisma/client';
import { withoutRecordValues } from '@/lib/database-error';

const prismaGlobal = globalThis as unknown as {
    prisma?: PrismaClient;
};

/** Every query goes through here so that errors never carry the user's records to the logs. */
const createClient = () =>
    new PrismaClient().$extends({
        query: {
            async $allOperations({ model, operation, args, query }) {
                try {
                    return await query(args);
                } catch (error) {
                    throw withoutRecordValues(error, model ? `${model}.${operation}` : operation);
                }
            },
        },
        // The extension changes no query or result, so the client keeps its type.
    }) as unknown as PrismaClient;

export const prisma = prismaGlobal.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') {
    prismaGlobal.prisma = prisma;
}
