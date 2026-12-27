import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { listFinancialGoals } from '@/modules/goals/service';
import { GoalsTable } from '@/components/goals/live-lists';
import { GoalDialogButton } from '@/components/goals/goal-dialogs';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { listGoalMovements } from '@/modules/goals/movements';
import { loadGoalFunding } from '@/modules/goals/investments';
import { calculateGoalProgress } from '@/modules/goals/progress';
import { formatCurrency } from '@/lib/money';
import { goalItem } from './rows';
import { requirePageUser } from '@/lib/auth/require-user';
import { PageHeader } from '@/components/page-header';
import styles from './page.module.css';

export const metadata: Metadata = { title: 'Metas | Finance' };

export const dynamic = 'force-dynamic';

export default async function GoalsPage() {
    const user = await requirePageUser();
    const goals = await listFinancialGoals(prisma, user.id);
    const [histories, { funding, options }] = await Promise.all([
        Promise.all(goals.map((goal) => listGoalMovements(prisma, user.id, goal.id))),
        loadGoalFunding(prisma, user.id),
    ]);
    const rows = goals.map((goal, index) => goalItem(goal, histories[index], funding.get(goal.id)));
    const investments = options.map((option) => ({
        id: option.id,
        name: option.name,
        balanceInCents: option.balanceInCents === null ? null : option.balanceInCents.toString(),
    }));
    const saved = rows.reduce((sum, goal) => sum + BigInt(goal.savedInCents), BigInt(0));
    const target = rows.reduce((sum, goal) => sum + BigInt(goal.targetInCents), BigInt(0));
    const reached = rows.filter((goal) => BigInt(goal.savedInCents) >= BigInt(goal.targetInCents)).length;

    return (
        <div className={`finance-page ${styles.page}`}>
            <PageHeader
                title="Metas financeiras"
                description="Acompanhe quanto já reservou para cada meta: registrando à mão ou pelos saldos dos investimentos ligados a ela."
                actions={
                    <GoalDialogButton dialog="goal" investments={investments}>
                        Nova meta
                    </GoalDialogButton>
                }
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
            <GoalsTable goals={rows} investments={investments} />
        </div>
    );
}
