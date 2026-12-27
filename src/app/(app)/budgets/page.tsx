import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { listCategories } from '@/modules/categories/service';
import { BudgetOverview } from '@/components/budgets/overview';
import { currentMonth } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { isPeriod } from '@/lib/period';

export const metadata: Metadata = { title: 'Orçamentos | Finance' };

export const dynamic = 'force-dynamic';
export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
    const user = await requirePageUser();
    const { period: requested } = await searchParams;
    const period = isPeriod(requested) ? requested : currentMonth();
    const [report, saved, categories] = await Promise.all([
        getCategoryBudgetReport(prisma, user.id, period),
        prisma.categoryBudget.findMany({
            where: { userId: user.id, period },
            select: { categoryId: true, limitInCents: true },
        }),
        listCategories(prisma, user.id),
    ]);
    const limits = new Map(saved.map((b) => [b.categoryId, b.limitInCents]));
    const colors = new Map(categories.map((category) => [category.id, category.color]));
    const rows = report.categories.map((c) => ({
        id: c.categoryId,
        order: c.name,
        name: c.name,
        color: colors.get(c.categoryId),
        spent: c.spentInCents.toString(),
        limit: limits.get(c.categoryId)?.toString() ?? null,
    }));
    return (
        <>
            <BudgetOverview key={period} period={period} rows={rows} />
        </>
    );
}
