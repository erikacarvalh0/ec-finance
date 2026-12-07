import type { FinancialGoal } from '@prisma/client';
import { Card } from '@/components/ecds-v1/compat';
import type { LiveRow } from '@/components/live-list';
import { GoalContributionProjection } from '@/components/goals/goal-contribution-projection';
import { GoalMovementForm } from '@/components/goals/goal-movement-form';
import { GoalMovementHistory } from '@/components/goals/live-lists';
import { formatCurrency } from '@/lib/money';
import { goalMovementItem, type Movement } from './movement-item';
import { calculateGoalProgress } from '@/modules/goals/progress';
import { formatDate } from '@/lib/format';

// Goals page items. Client-safe (no server imports): the page renders its
// items with them, and the forms render a just-created goal or movement from
// the plain data their actions return (see live-list).

export function goalItem(goal: FinancialGoal, movements: Movement[]): LiveRow {
    const progress = calculateGoalProgress(goal.savedInCents, goal.targetInCents);
    return {
        id: goal.id,
        node: (
            <Card padding="lg">
                <h2>{goal.name}</h2>
                <p>Reservado: {formatCurrency(goal.savedInCents)}</p>
                <p>Objetivo: {formatCurrency(goal.targetInCents)}</p>
                <p>Faltam: {formatCurrency(progress.remainingInCents)}</p>
                {goal.deadline && <p>Prazo: {formatDate(goal.deadline)}</p>}
                <progress value={progress.percentage} max={100} aria-label={`Progresso da meta ${goal.name}`} />
                <p>{progress.percentage}% concluído</p>
                <GoalContributionProjection
                    targetInCents={goal.targetInCents.toString()}
                    savedInCents={goal.savedInCents.toString()}
                />
                <h3>Registrar aporte ou retirada</h3>
                <GoalMovementForm goalId={goal.id} />
                <h3>Últimas movimentações</h3>
                <GoalMovementHistory goalId={goal.id} movements={movements.map(goalMovementItem)} />
            </Card>
        ),
    };
}
