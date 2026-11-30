import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { BudgetCategoryCard } from '@/components/budgets/budget-category-card';
import { NewCategoryForm } from '@/components/budgets/forms';
import { CopyPreviousMonthBudgets } from '@/components/budgets/copy-previous';
import { previousBudgetPeriod } from '@/modules/budgets/carryover';

export const dynamic = 'force-dynamic';

export default async function BudgetsPage({
    searchParams,
}: {
    searchParams: Promise<{ period?: string }>;
}) {
    const session = await auth();
    if (!session?.user?.id) redirect('/sign-in');

    const { period: requested } = await searchParams;
    const currentPeriod = new Date().toISOString().slice(0, 7);
    const period = requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested)
        ? requested
        : currentPeriod;
    const [report, previousReport] = await Promise.all([
        getCategoryBudgetReport(prisma, session.user.id, period),
        getCategoryBudgetReport(prisma, session.user.id, previousBudgetPeriod(period)),
    ]);
    const previousCategories = new Map(previousReport.categories.map((category) => [
        category.categoryId, category,
    ]));

    return (
        <main className="finance-page">
            <Link href="/">← Voltar ao dashboard</Link>
            <h1>Orçamentos por categoria</h1>
            <p>
                Acompanhe os gastos registrados em cada categoria no mês escolhido.
                Os alertas começam em 80% do limite.
                A simulação de saldo acumulado considera apenas a sobra do mês anterior,
                sem alterar os limites ou os alertas cadastrados.
            </p>
            <Card padding="lg">
                <h2>Selecionar período</h2>
                <form action="/budgets">
                    <label>
                        Mês
                        <input type="month" name="period" defaultValue={period} required />
                    </label>
                    <button type="submit">Consultar</button>
                </form>
            </Card>
            <Card padding="lg">
                <h2>Reutilizar orçamento</h2>
                <p>Copie os limites do mês anterior apenas para categorias ainda sem limite neste mês.</p>
                <CopyPreviousMonthBudgets targetPeriod={period} />
            </Card>
            <Card padding="lg">
                <h2>Categorias</h2>
                <NewCategoryForm />
            </Card>
            {report.categories.length === 0 && (
                <p>Adicione sua primeira categoria para configurar um orçamento.</p>
            )}
            <div className="investment-grid">
                {report.categories.map((category) => (
                    <BudgetCategoryCard
                        key={category.categoryId}
                        category={category}
                        previous={previousCategories.get(category.categoryId)}
                        period={period}
                    />
                ))}
            </div>
        </main>
    );
}
