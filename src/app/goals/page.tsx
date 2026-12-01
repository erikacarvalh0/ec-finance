import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { listFinancialGoals } from '@/modules/goals/service';
import { FinancialGoalForm } from '@/components/goals/financial-goal-form';
import { GoalsGrid } from '@/components/goals/live-lists';
import { listGoalMovements } from '@/modules/goals/movements';
import { goalItem } from './rows';

export const dynamic = 'force-dynamic';

export default async function GoalsPage() {
    const session = await auth();
    if (!session?.user?.id) redirect('/sign-in');
    const goals = await listFinancialGoals(prisma, session.user.id);
    const histories = await Promise.all(goals.map((goal) =>
        listGoalMovements(prisma, session.user.id, goal.id),
    ));

    return (
        <main className="finance-page">
            <Link href="/">← Voltar ao dashboard</Link>
            <h1>Metas financeiras</h1>
            <p>Acompanhe metas e valores reservados informados manualmente. Esses valores não são saldos bancários sincronizados.</p>
            <Card padding="lg">
                <h2>Nova meta</h2>
                <FinancialGoalForm />
                <p>Informe os valores em reais. Exemplo: 1500,00.</p>
            </Card>
            <GoalsGrid goals={goals.map((goal, index) => goalItem(goal, histories[index]))} />
        </main>
    );
}
