import { Prisma } from '@prisma/client';

const isSerializationFailure = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';

/**
 * Runs a Serializable transaction again when Postgres aborts it for a write
 * conflict (P2034). Unrelated writes, even by different users, can collide on
 * shared index pages; a short jittered retry almost always succeeds. The
 * aborted attempt is rolled back, so `run` must hold the whole transaction
 * and nothing outside the database. Waits about 20, 40, 80 and 160 ms between
 * the five attempts.
 */
export async function withSerializableRetry<T>(
    run: () => Promise<T>,
    { attempts = 5, baseDelayMs = 20 }: { attempts?: number; baseDelayMs?: number } = {},
): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await run();
        } catch (error) {
            if (!isSerializationFailure(error) || attempt >= attempts) throw error;
            await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1) * (1 + Math.random())));
        }
    }
}
