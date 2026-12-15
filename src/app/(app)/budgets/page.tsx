import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { BudgetOverview } from '@/components/budgets/overview';
import { currentMonth } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';

export const dynamic = 'force-dynamic';
export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
    const user = await requirePageUser();
    const { period: requested } = await searchParams;
    const period = requested && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested) ? requested : currentMonth();
    const [report, saved] = await Promise.all([
        getCategoryBudgetReport(prisma, user.id, period),
        prisma.categoryBudget.findMany({
            where: { userId: user.id, period },
            select: { categoryId: true, limitInCents: true },
        }),
    ]);
    const limits = new Map(saved.map((b) => [b.categoryId, b.limitInCents]));
    const rows = report.categories.map((c) => ({
        id: c.categoryId,
        order: c.name,
        name: c.name,
        spent: c.spentInCents.toString(),
        limit: limits.get(c.categoryId)?.toString() ?? null,
    }));
    return (
        <>
            <BudgetOverview key={period} period={period} rows={rows} />
        </>
    );
}
