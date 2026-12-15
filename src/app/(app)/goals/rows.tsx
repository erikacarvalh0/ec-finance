import type { FinancialGoal } from '@prisma/client';
import type { LiveItem, LiveRow } from '@/components/live-list';
import { goalMovementItem, type Movement } from './movement-item';

// Goals page items. Client-safe (no server imports): the page builds them, and
// the "Nova meta" dialog builds a just-created goal from the plain data its
// action returns (see live-list). The table renders them (GoalsTable).

export type GoalRow = LiveItem & {
    name: string;
    /** "YYYY-MM-DD", or null without a deadline. */
    deadline: string | null;
    savedInCents: string;
    targetInCents: string;
    /** The history table's rows, newest first. */
    movements: LiveRow[];
};

export function goalItem(goal: FinancialGoal, movements: Movement[]): GoalRow {
    return {
        id: goal.id,
        name: goal.name,
        deadline: goal.deadline ? goal.deadline.toISOString().slice(0, 10) : null,
        savedInCents: goal.savedInCents.toString(),
        targetInCents: goal.targetInCents.toString(),
        movements: movements.map(goalMovementItem),
    };
}
