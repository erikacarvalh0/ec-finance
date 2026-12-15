'use client';

import { useState } from 'react';
import { LiveListGate, LiveRows, useHasLiveItems, useLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { AppDialog } from '@/components/app-dialog';
import { DataTable } from '@/components/data-table';
import { Button, Card } from '@/components/ecds-v1/compat';
import { EmptyState } from '@/components/empty-state';
import { FormFeedback } from '@/components/FormFeedback';
import kit from '@/components/form-kit/fields.module.css';
import { RowActions } from '@/components/row-actions';
import type { GoalRow } from '@/app/(app)/goals/rows';
import { formatDate } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { calculateGoalProgress } from '@/modules/goals/progress';
import { GoalContributionProjection } from './goal-contribution-projection';
import { GoalDialogButton, GoalMovementDialog } from './goal-dialogs';
import styles from './goals-table.module.css';

// Client lists of the goals page, so goals and movements just added show up
// right away (see live-list). Items are built on the server (src/app/(app)/goals/rows.tsx).

const deadlineLabel = (deadline: string | null) =>
    deadline ? formatDate(new Date(deadline + 'T00:00:00Z')) : 'Sem prazo';

function progressOf(goal: GoalRow) {
    return calculateGoalProgress(BigInt(goal.savedInCents), BigInt(goal.targetInCents));
}

/** One row per goal: how much is saved toward it. Movements and details open from the row menu. */
export function GoalsTable({ goals: serverGoals }: { goals: GoalRow[] }) {
    const goals = useLiveItems(LIVE_LISTS.goals, serverGoals);
    const [dialog, setDialog] = useState<{ kind: 'movement' | 'details'; id: string } | null>(null);
    const [message, setMessage] = useState('');
    // Looked up on every render, so an open dialog shows the totals after a refresh.
    const open = dialog && goals.find((goal) => goal.id === dialog.id);

    if (!goals.length)
        return (
            <EmptyState
                message="Nenhuma meta cadastrada."
                hint="Crie uma meta para acompanhar quanto já reservou e quanto falta."
                action={<GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>}
            />
        );

    return (
        <>
            <FormFeedback message={message} />
            <Card padding="lg">
                <header className={styles.header}>
                    <h2>Suas metas</h2>
                </header>
                <DataTable label="Metas">
                    <thead>
                        <tr>
                            <th scope="col">Meta</th>
                            <th scope="col">Prazo</th>
                            <th scope="col" data-align="end">
                                Reservado
                            </th>
                            <th scope="col" data-align="end">
                                Objetivo
                            </th>
                            <th scope="col">Progresso</th>
                            <th scope="col" className={styles.actions}>
                                Ações
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {goals.map((goal) => {
                            const progress = progressOf(goal);
                            return (
                                <tr key={goal.id}>
                                    <th scope="row" className={styles.name}>
                                        {goal.name}
                                    </th>
                                    <td>{deadlineLabel(goal.deadline)}</td>
                                    <td data-align="end">{formatCurrency(BigInt(goal.savedInCents))}</td>
                                    <td data-align="end">{formatCurrency(BigInt(goal.targetInCents))}</td>
                                    <td>
                                        <span className={styles.progress}>
                                            <progress
                                                value={progress.percentage}
                                                max={100}
                                                aria-label={`Progresso da meta ${goal.name}`}
                                            />
                                            <span>{progress.percentage}%</span>
                                        </span>
                                    </td>
                                    <td className={styles.actions}>
                                        <RowActions
                                            label={`Ações de ${goal.name}`}
                                            items={[
                                                {
                                                    label: 'Registrar movimentação',
                                                    onSelect: () => {
                                                        setMessage('');
                                                        setDialog({ kind: 'movement', id: goal.id });
                                                    },
                                                },
                                                {
                                                    label: 'Ver detalhes',
                                                    onSelect: () => setDialog({ kind: 'details', id: goal.id }),
                                                },
                                            ]}
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </DataTable>
            </Card>
            {open && dialog.kind === 'movement' && (
                <GoalMovementDialog
                    goal={{ id: open.id, name: open.name }}
                    onClose={() => setDialog(null)}
                    onSaved={setMessage}
                />
            )}
            {open && dialog.kind === 'details' && (
                <GoalDetailsDialog
                    goal={open}
                    onClose={() => setDialog(null)}
                    onRegister={() => {
                        setMessage('');
                        setDialog({ kind: 'movement', id: open.id });
                    }}
                />
            )}
        </>
    );
}

/** "Ver detalhes": the goal's totals, the monthly contribution calculator and its history. */
function GoalDetailsDialog({
    goal,
    onClose,
    onRegister,
}: {
    goal: GoalRow;
    onClose: () => void;
    onRegister: () => void;
}) {
    const progress = progressOf(goal);
    return (
        <AppDialog title={goal.name} size="lg" onClose={onClose}>
            <dl className={styles.summary}>
                <div>
                    <dt>Reservado</dt>
                    <dd>{formatCurrency(BigInt(goal.savedInCents))}</dd>
                </div>
                <div>
                    <dt>Objetivo</dt>
                    <dd>{formatCurrency(BigInt(goal.targetInCents))}</dd>
                </div>
                <div>
                    <dt>Faltam</dt>
                    <dd>{formatCurrency(progress.remainingInCents)}</dd>
                </div>
                <div>
                    <dt>Prazo</dt>
                    <dd>{deadlineLabel(goal.deadline)}</dd>
                </div>
            </dl>
            <div className={styles.section}>
                <GoalContributionProjection targetInCents={goal.targetInCents} savedInCents={goal.savedInCents} />
            </div>
            <section className={styles.section} aria-label={`Últimas movimentações de ${goal.name}`}>
                <h3>Últimas movimentações</h3>
                <GoalMovementHistory goalId={goal.id} movements={goal.movements} />
            </section>
            <div className={kit.actions}>
                <Button type="button" onClick={onRegister}>
                    Registrar movimentação
                </Button>
            </div>
        </AppDialog>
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
