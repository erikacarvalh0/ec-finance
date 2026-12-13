'use client';

import { Fragment } from 'react';
import { LiveListGate, LiveRows, useHasLiveItems, useLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { GoalDialogButton } from './goal-dialogs';

// Client lists of the goals page, so goals and movements just added show up
// right away (see live-list). Items are built on the server (src/app/(app)/goals/rows.tsx).

export function GoalsGrid({ goals: serverGoals, className }: { goals: LiveRow[]; className?: string }) {
    const goals = useLiveItems(LIVE_LISTS.goals, serverGoals);
    if (!goals.length)
        return (
            <EmptyState
                message="Nenhuma meta cadastrada."
                hint="Crie uma meta para acompanhar quanto já reservou e quanto falta."
                action={<GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>}
            />
        );
    return (
        <div className={className}>
            {goals.map((goal) => (
                <Fragment key={goal.id}>{goal.node}</Fragment>
            ))}
        </div>
    );
}

export function GoalMovementHistory({ goalId, movements }: { goalId: string; movements: LiveRow[] }) {
    const key = LIVE_LISTS.goalMovements(goalId);
    return (
        <>
            <LiveListGate liveKey={key} visible={movements.length > 0}>
                <DataTable label="Movimentações da meta">
                    <thead>
                        <tr>
                            <th scope="col">Data</th>
                            <th scope="col">Tipo</th>
                            <th scope="col" data-align="end">
                                Valor
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <LiveRows liveKey={key} rows={movements} />
                    </tbody>
                </DataTable>
            </LiveListGate>
            <EmptyHistory liveKey={key} visible={movements.length === 0} />
        </>
    );
}

function EmptyHistory({ liveKey, visible }: { liveKey: string; visible: boolean }) {
    const added = useHasLiveItems(liveKey);
    if (!visible || added) return null;
    return <EmptyState compact message="Nenhuma movimentação registrada." />;
}
