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
import { TableFooter, usePaging } from '@/components/table-footer';
import type { GoalInvestmentOption, GoalRow } from '@/app/(app)/goals/rows';
import { formatDate } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { calculateGoalProgress } from '@/modules/goals/progress';
import { GoalContributionProjection } from './goal-contribution-projection';
import { GoalDialogButton, GoalInvestmentsDialog, GoalMovementDialog } from './goal-dialogs';
import styles from './goals-table.module.css';
import { utcDate } from '@/lib/period';

// Client lists of the goals page, so goals and movements just added show up
// right away (see live-list). Items are built on the server (src/app/(app)/goals/rows.tsx).

const deadlineLabel = (deadline: string | null) => (deadline ? formatDate(utcDate(deadline)) : 'Sem prazo');

function progressOf(goal: GoalRow) {
    return calculateGoalProgress(BigInt(goal.savedInCents), BigInt(goal.targetInCents));
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * One row per goal: how much is saved toward it. Movements, the linked
 * investments and the details open from the row menu.
 */
export function GoalsTable({
    goals: serverGoals,
    investments,
}: {
    goals: GoalRow[];
    /** The unarchived investments a goal can be linked to. */
    investments: GoalInvestmentOption[];
}) {
    const goals = useLiveItems(LIVE_LISTS.goals, serverGoals);
    const paging = usePaging(goals);
    const [dialog, setDialog] = useState<{ kind: 'movement' | 'details' | 'investments'; id: string } | null>(null);
    const show = (kind: 'movement' | 'investments', id: string) => {
        setMessage('');
        setDialog({ kind, id });
    };
    const [message, setMessage] = useState('');
    // Looked up on every render, so an open dialog shows the totals after a refresh.
    const open = dialog && goals.find((goal) => goal.id === dialog.id);

    if (!goals.length)
        return (
            <EmptyState
                message="Nenhuma meta cadastrada."
                hint="Crie uma meta para acompanhar quanto já reservou e quanto falta."
                action={
                    <GoalDialogButton dialog="goal" investments={investments}>
                        Nova meta
                    </GoalDialogButton>
                }
            />
        );

    return (
        <>
            <FormFeedback message={message} />
            <Card padding="lg">
                <header className={styles.header}>
                    <h2>Suas metas</h2>
                </header>
                <DataTable label="Metas" cards>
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
                        {paging.visible.map((goal) => {
                            const progress = progressOf(goal);
                            return (
                                <tr key={goal.id}>
                                    <th scope="row" data-card="title" className={styles.name}>
                                        {goal.name}
                                    </th>
                                    <td data-card="start" data-label="Prazo">
                                        {deadlineLabel(goal.deadline)}
                                    </td>
                                    <td data-card="amount" data-label="Reservado" data-align="end">
                                        {formatCurrency(BigInt(goal.savedInCents))}
                                        {goal.investments.length > 0 && (
                                            <span className={styles.source}>
                                                {plural(goal.investments.length, 'investimento', 'investimentos')}
                                            </span>
                                        )}
                                    </td>
                                    <td data-card="end" data-label="Objetivo" data-align="end">
                                        {formatCurrency(BigInt(goal.targetInCents))}
                                    </td>
                                    <td data-card="wide" data-label="Progresso">
                                        <span className={styles.progress}>
                                            <progress
                                                value={progress.percentage}
                                                max={100}
                                                aria-label={`Progresso da meta ${goal.name}`}
                                            />
                                            <span>{progress.percentage}%</span>
                                        </span>
                                    </td>
                                    <td data-card="actions" className={styles.actions}>
                                        <RowActions
                                            label={`Ações de ${goal.name}`}
                                            items={[
                                                // A goal funded by investments follows their balances.
                                                ...(goal.investments.length
                                                    ? []
                                                    : [
                                                          {
                                                              label: 'Registrar movimentação',
                                                              onSelect: () => show('movement', goal.id),
                                                          },
                                                      ]),
                                                {
                                                    label: 'Ligar investimentos',
                                                    onSelect: () => show('investments', goal.id),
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
                <TableFooter label="Paginação das metas" noun="metas" {...paging.footer} />
            </Card>
            {open && dialog.kind === 'movement' && (
                <GoalMovementDialog
                    goal={{ id: open.id, name: open.name }}
                    onClose={() => setDialog(null)}
                    onSaved={setMessage}
                />
            )}
            {open && dialog.kind === 'investments' && (
                <GoalInvestmentsDialog
                    goal={open}
                    investments={investments}
                    onClose={() => setDialog(null)}
                    onSaved={setMessage}
                />
            )}
            {open && dialog.kind === 'details' && (
                <GoalDetailsDialog
                    goal={open}
                    onClose={() => setDialog(null)}
                    onRegister={() => show('movement', open.id)}
                    onLink={() => show('investments', open.id)}
                />
            )}
        </>
    );
}

/**
 * "Ver detalhes": the goal's totals, the monthly contribution calculator, and
 * where the saved amount comes from (its investments, or its movements).
 */
function GoalDetailsDialog({
    goal,
    onClose,
    onRegister,
    onLink,
}: {
    goal: GoalRow;
    onClose: () => void;
    onRegister: () => void;
    onLink: () => void;
}) {
    const linked = goal.investments.length > 0;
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
            {linked ? (
                <section className={styles.section} aria-label={`Investimentos de ${goal.name}`}>
                    <h3>Investimentos ligados</h3>
                    <GoalInvestmentShares goal={goal} />
                    <p className={kit.hint}>
                        O valor reservado segue o saldo mais recente de cada investimento. Um investimento ligado a mais
                        de uma meta é dividido igualmente entre elas.
                    </p>
                </section>
            ) : (
                <section className={styles.section} aria-label={`Últimas movimentações de ${goal.name}`}>
                    <h3>Últimas movimentações</h3>
                    <GoalMovementHistory goalId={goal.id} movements={goal.movements} />
                </section>
            )}
            <div className={kit.actions}>
                <Button type="button" variant={linked ? 'primary' : 'secondary'} onClick={onLink}>
                    Ligar investimentos
                </Button>
                {!linked && (
                    <Button type="button" onClick={onRegister}>
                        Registrar movimentação
                    </Button>
                )}
            </div>
        </AppDialog>
    );
}

/** Each linked investment's balance and the part of it that counts for the goal. */
function GoalInvestmentShares({ goal }: { goal: GoalRow }) {
    return (
        <DataTable label="Investimentos da meta" cards>
            <thead>
                <tr>
                    <th scope="col">Investimento</th>
                    <th scope="col" data-align="end">
                        Saldo
                    </th>
                    <th scope="col">Dividido com</th>
                    <th scope="col" data-align="end">
                        Nesta meta
                    </th>
                </tr>
            </thead>
            <tbody>
                {goal.investments.map((investment) => (
                    <tr key={investment.id}>
                        <td data-card="title">
                            {investment.name}
                            {investment.archived && <span className={styles.source}>Arquivado, não conta</span>}
                        </td>
                        <td data-card="start" data-label="Saldo" data-align="end">
                            {investment.balanceInCents === null
                                ? 'Sem saldo'
                                : formatCurrency(BigInt(investment.balanceInCents))}
                        </td>
                        <td data-card="end" data-label="Dividido com">
                            {investment.goalCount === 1
                                ? 'Só esta meta'
                                : plural(investment.goalCount - 1, 'outra meta', 'outras metas')}
                        </td>
                        <td data-card="amount" data-label="Nesta meta" data-align="end">
                            {formatCurrency(BigInt(investment.shareInCents))}
                        </td>
                    </tr>
                ))}
            </tbody>
        </DataTable>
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
