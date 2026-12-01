/** Progress of a goal: dependency-free, so it also runs in client components. */
export function calculateGoalProgress(savedInCents: bigint, targetInCents: bigint) {
    if (targetInCents <= BigInt(0) || savedInCents < BigInt(0)) {
        throw new Error('Invalid goal amounts');
    }
    const remainingInCents = savedInCents >= targetInCents
        ? BigInt(0) : targetInCents - savedInCents;
    const percentage = Number(
        savedInCents >= targetInCents
            ? BigInt(100) : savedInCents * BigInt(100) / targetInCents
    );
    return { percentage, remainingInCents };
}
