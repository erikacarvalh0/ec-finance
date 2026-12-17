/**
 * Goals funded by investments. Dependency-free, so the page and the tests share it.
 *
 * A goal with linked investments has a saved amount that follows their latest
 * balances: each investment's latest snapshot, split equally between every goal
 * it funds. The cents that do not split evenly go one each to the goals linked
 * first, so the shares always add up to the balance. Archived investments and
 * investments without a balance count as zero. A goal without links keeps the
 * amount recorded by hand (FinancialGoal.savedInCents and its movements).
 */

export type LinkedInvestment = {
    id: string;
    name: string;
    archived: boolean;
    /** The latest snapshot's amount, or null without any. */
    balanceInCents: bigint | null;
};

/** One link, in the order it was created. */
export type GoalLink = { goalId: string; investmentId: string };

export type GoalShare = {
    investmentId: string;
    name: string;
    balanceInCents: bigint | null;
    archived: boolean;
    /** How many goals the investment funds. */
    goalCount: number;
    /** This goal's part of the balance. */
    shareInCents: bigint;
};

export type GoalFunding = { savedInCents: bigint; shares: GoalShare[] };

/** Each linked goal's saved amount and the share of each of its investments. */
export function fundGoalsFromInvestments(
    links: readonly GoalLink[],
    investments: readonly LinkedInvestment[],
): Map<string, GoalFunding> {
    const byId = new Map(investments.map((investment) => [investment.id, investment]));
    const goalsOf = new Map<string, string[]>();
    for (const link of links) {
        if (!byId.has(link.investmentId)) continue;
        const goals = goalsOf.get(link.investmentId) ?? [];
        if (!goals.includes(link.goalId)) goals.push(link.goalId);
        goalsOf.set(link.investmentId, goals);
    }

    const funding = new Map<string, GoalFunding>();
    for (const [investmentId, goals] of goalsOf) {
        const investment = byId.get(investmentId)!;
        const balance =
            investment.archived || investment.balanceInCents === null || investment.balanceInCents < BigInt(0)
                ? BigInt(0)
                : investment.balanceInCents;
        const count = BigInt(goals.length);
        const base = balance / count;
        const rest = balance % count;
        goals.forEach((goalId, index) => {
            const shareInCents = base + (BigInt(index) < rest ? BigInt(1) : BigInt(0));
            const goal = funding.get(goalId) ?? { savedInCents: BigInt(0), shares: [] };
            goal.savedInCents += shareInCents;
            goal.shares.push({
                investmentId,
                name: investment.name,
                balanceInCents: investment.balanceInCents,
                archived: investment.archived,
                goalCount: goals.length,
                shareInCents,
            });
            funding.set(goalId, goal);
        });
    }
    return funding;
}
