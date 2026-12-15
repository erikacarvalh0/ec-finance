import { Prisma } from '@prisma/client';

const isSerializationFailure = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';

/**
 * Runs a Serializable transaction again when Postgres aborts it for a write
 * conflict (P2034). Unrelated writes, even by different users, can collide on
 * shared index pages; a short jittered retry almost always succeeds. The
 * aborted attempt is rolled back, so `run` must hold the whole transaction
 * and nothing outside the database. Waits about 20, 40, 80, 160, 320 ms and
 * then at most 500 ms (each doubled by up to a random factor, so colliding
 * writes spread out) between the eight attempts: about 2 s at worst. Five
 * attempts were not always enough for several users writing at once.
 */
export async function withSerializableRetry<T>(
    run: () => Promise<T>,
    {
        attempts = 8,
        baseDelayMs = 20,
        maxDelayMs = 500,
    }: { attempts?: number; baseDelayMs?: number; maxDelayMs?: number } = {},
): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await run();
        } catch (error) {
            if (!isSerializationFailure(error) || attempt >= attempts) throw error;
            const delay = Math.min(baseDelayMs * 2 ** (attempt - 1), maxDelayMs) * (1 + Math.random());
            await new Promise((resolve) => setTimeout(resolve, delay));
        }
    }
}
