import { prisma } from '@/lib/prisma';
import { listFinancialGoals } from '@/modules/goals/service';
import { GoalsGrid } from '@/components/goals/live-lists';
import { GoalDialogButton } from '@/components/goals/goal-dialogs';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { listGoalMovements } from '@/modules/goals/movements';
import { calculateGoalProgress } from '@/modules/goals/progress';
import { formatCurrency } from '@/lib/money';
import { goalItem } from './rows';
import { requirePageUser } from '@/lib/auth/require-user';
import { PageHeader } from '@/components/page-header';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export default async function GoalsPage() {
    const user = await requirePageUser();
    const goals = await listFinancialGoals(prisma, user.id);
    const histories = await Promise.all(goals.map((goal) => listGoalMovements(prisma, user.id, goal.id)));
    const saved = goals.reduce((sum, goal) => sum + goal.savedInCents, BigInt(0));
    const target = goals.reduce((sum, goal) => sum + goal.targetInCents, BigInt(0));
    const reached = goals.filter((goal) => goal.savedInCents >= goal.targetInCents).length;

    return (
        <div className={`finance-page ${styles.page}`}>
            <PageHeader
                title="Metas financeiras"
                description="Acompanhe metas e valores reservados informados manualmente. Esses valores não são saldos bancários sincronizados."
                actions={<GoalDialogButton dialog="goal">Nova meta</GoalDialogButton>}
            />
            {goals.length > 0 && (
                <IndicatorGrid label="Indicadores de metas">
                    <IndicatorCard
                        title="Total reservado"
                        value={formatCurrency(saved)}
                        icon="balance"
                        highlighted
                        detail={`Em ${goals.length} ${goals.length === 1 ? 'meta' : 'metas'}`}
                    />
                    <IndicatorCard
                        title="Total dos objetivos"
                        value={formatCurrency(target)}
                        icon="limit"
                        detail={`Faltam ${formatCurrency(target > saved ? target - saved : BigInt(0))}`}
                    />
                    <IndicatorCard
                        title="Progresso geral"
                        value={`${calculateGoalProgress(saved, target).percentage}%`}
                        icon="percentage"
                        detail={`${reached} de ${goals.length} ${goals.length === 1 ? 'meta atingida' : 'metas atingidas'}`}
                    />
                </IndicatorGrid>
            )}
            <GoalsGrid className={styles.goals} goals={goals.map((goal, index) => goalItem(goal, histories[index]))} />
        </div>
    );
}
