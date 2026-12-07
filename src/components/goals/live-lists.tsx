'use client';

import { Fragment } from 'react';
import { useLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { EmptyState } from '@/components/empty-state';

// Client lists of the goals page, so goals and movements just added show up
// right away (see live-list). Items are built on the server (src/app/(app)/goals/rows.tsx).

export function GoalsGrid({ goals: serverGoals }: { goals: LiveRow[] }) {
    const goals = useLiveItems(LIVE_LISTS.goals, serverGoals);
    if (!goals.length) return <EmptyState message="Nenhuma meta cadastrada." />;
    return (
        <div className="investment-grid">
            {goals.map((goal) => (
                <Fragment key={goal.id}>{goal.node}</Fragment>
            ))}
        </div>
    );
}

export function GoalMovementHistory({ goalId, movements: serverMovements }: { goalId: string; movements: LiveRow[] }) {
    const movements = useLiveItems(LIVE_LISTS.goalMovements(goalId), serverMovements);
    if (!movements.length) return <EmptyState compact message="Nenhuma movimentação registrada." />;
    return (
        <ul className="valuation-history">
            {movements.map((movement) => (
                <li key={movement.id}>{movement.node}</li>
            ))}
        </ul>
    );
}
