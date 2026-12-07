import { Card } from '@/components/ecds-v1/compat';
import { prisma } from '@/lib/prisma';
import { listFinancialGoals } from '@/modules/goals/service';
import { FinancialGoalForm } from '@/components/goals/financial-goal-form';
import { GoalsGrid } from '@/components/goals/live-lists';
import { listGoalMovements } from '@/modules/goals/movements';
import { goalItem } from './rows';
import { requirePageUser } from '@/lib/auth/require-user';
import { PageHeader } from '@/components/page-header';

export const dynamic = 'force-dynamic';

export default async function GoalsPage() {
    const user = await requirePageUser();
    const goals = await listFinancialGoals(prisma, user.id);
    const histories = await Promise.all(goals.map((goal) => listGoalMovements(prisma, user.id, goal.id)));

    return (
        <div className="finance-page">
            <PageHeader
                title="Metas financeiras"
                description="Acompanhe metas e valores reservados informados manualmente. Esses valores não são saldos bancários sincronizados."
            />
            <Card padding="lg">
                <h2>Nova meta</h2>
                <FinancialGoalForm />
                <p>Informe os valores em reais. Exemplo: 1500,00.</p>
            </Card>
            <GoalsGrid goals={goals.map((goal, index) => goalItem(goal, histories[index]))} />
        </div>
    );
}
