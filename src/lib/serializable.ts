import { Prisma } from '@prisma/client';

const isSerializationFailure = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';

/**
 * Runs a Serializable transaction again when Postgres aborts it for a write
 * conflict (P2034). Unrelated writes, even by different users, can collide on
 * shared index pages; a short jittered retry almost always succeeds.
 */
export async function withSerializableRetry<T>(
    run: () => Promise<T>,
    { attempts = 3, baseDelayMs = 20 }: { attempts?: number; baseDelayMs?: number } = {},
): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await run();
        } catch (error) {
            if (!isSerializationFailure(error) || attempt >= attempts) throw error;
            await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt * (1 + Math.random())));
        }
    }
}
