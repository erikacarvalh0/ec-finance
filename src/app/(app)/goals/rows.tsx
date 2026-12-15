import type { FinancialGoal } from '@prisma/client';
import type { LiveItem, LiveRow } from '@/components/live-list';
import type { GoalFunding } from '@/modules/goals/linked';
import { goalMovementItem, type Movement } from './movement-item';

// Goals page items. Client-safe (no server imports): the page builds them, and
// the "Nova meta" dialog builds a just-created goal from the plain data its
// action returns (see live-list). The table renders them (GoalsTable).

export type GoalRow = LiveItem & {
    name: string;
    /** "YYYY-MM-DD", or null without a deadline. */
    deadline: string | null;
    /** From the linked investments when there are any, else recorded by hand. */
    savedInCents: string;
    targetInCents: string;
    /** The investments that fund the goal; empty for a goal kept by hand. */
    investments: GoalInvestmentShare[];
    /** The history table's rows, newest first. */
    movements: LiveRow[];
};

export type GoalInvestmentShare = {
    id: string;
    name: string;
    archived: boolean;
    balanceInCents: string | null;
    /** How many goals split the investment. */
    goalCount: number;
    shareInCents: string;
};

/** An investment a goal can be linked to. */
export type GoalInvestmentOption = { id: string; name: string; balanceInCents: string | null };

export function goalItem(goal: FinancialGoal, movements: Movement[], funding?: GoalFunding): GoalRow {
    return {
        id: goal.id,
        name: goal.name,
        deadline: goal.deadline ? goal.deadline.toISOString().slice(0, 10) : null,
        savedInCents: (funding ? funding.savedInCents : goal.savedInCents).toString(),
        targetInCents: goal.targetInCents.toString(),
        investments: (funding?.shares ?? []).map((share) => ({
            id: share.investmentId,
            name: share.name,
            archived: share.archived,
            balanceInCents: share.balanceInCents === null ? null : share.balanceInCents.toString(),
            goalCount: share.goalCount,
            shareInCents: share.shareInCents.toString(),
        })),
        movements: movements.map(goalMovementItem),
    };
}
