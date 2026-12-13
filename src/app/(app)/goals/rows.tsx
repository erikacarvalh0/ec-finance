import type { FinancialGoal } from '@prisma/client';
import { Card } from '@/components/ecds-v1/compat';
import type { LiveRow } from '@/components/live-list';
import { GoalContributionProjection } from '@/components/goals/goal-contribution-projection';
import { GoalDialogButton } from '@/components/goals/goal-dialogs';
import { GoalMovementHistory } from '@/components/goals/live-lists';
import { formatCurrency } from '@/lib/money';
import { goalMovementItem, type Movement } from './movement-item';
import { calculateGoalProgress } from '@/modules/goals/progress';
import { formatDate } from '@/lib/format';
import styles from './page.module.css';

// Goals page items. Client-safe (no server imports): the page renders its
// items with them, and the dialogs render a just-created goal or movement from
// the plain data their actions return (see live-list).

export function goalItem(goal: FinancialGoal, movements: Movement[]): LiveRow {
    const progress = calculateGoalProgress(goal.savedInCents, goal.targetInCents);
    return {
        id: goal.id,
        node: (
            <Card padding="lg">
                <header className={styles.sectionHeader}>
                    <div>
                        <h2>{goal.name}</h2>
                        <p>{goal.deadline ? `Prazo: ${formatDate(goal.deadline)}` : 'Sem prazo definido'}</p>
                    </div>
                    <GoalDialogButton dialog="movement" goal={{ id: goal.id, name: goal.name }} variant="secondary">
                        Registrar movimentação
                    </GoalDialogButton>
                </header>
                <dl className={styles.stats}>
                    <div>
                        <dt>Reservado</dt>
                        <dd>{formatCurrency(goal.savedInCents)}</dd>
                    </div>
                    <div>
                        <dt>Objetivo</dt>
                        <dd>{formatCurrency(goal.targetInCents)}</dd>
                    </div>
                    <div>
                        <dt>Faltam</dt>
                        <dd>{formatCurrency(progress.remainingInCents)}</dd>
                    </div>
                </dl>
                <div className={styles.progress}>
                    <progress value={progress.percentage} max={100} aria-label={`Progresso da meta ${goal.name}`} />
                    <span>{progress.percentage}% concluído</span>
                </div>
                <GoalContributionProjection
                    targetInCents={goal.targetInCents.toString()}
                    savedInCents={goal.savedInCents.toString()}
                />
                <section className={styles.history} aria-label={`Últimas movimentações de ${goal.name}`}>
                    <h3>Últimas movimentações</h3>
                    <GoalMovementHistory goalId={goal.id} movements={movements.map(goalMovementItem)} />
                </section>
            </Card>
        ),
    };
}
