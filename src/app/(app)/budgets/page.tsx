import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { previousBudgetPeriod } from '@/modules/budgets/carryover';
import { BudgetOverview } from '@/components/budgets/overview';
import { currentMonth } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';

export const dynamic = 'force-dynamic';
export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
    const user = await requirePageUser();
    const { period: requested } = await searchParams;
    const period = requested && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested) ? requested : currentMonth();
    const previous = previousBudgetPeriod(period);
    const [report, previousReport, saved] = await Promise.all([
        getCategoryBudgetReport(prisma, user.id, period),
        getCategoryBudgetReport(prisma, user.id, previous),
        prisma.categoryBudget.findMany({
            where: { userId: user.id, period: { in: [period, previous] } },
            select: { categoryId: true, period: true, limitInCents: true },
        }),
    ]);
    const limits = new Map(saved.map((b) => [b.period + ':' + b.categoryId, b.limitInCents]));
    const prior = new Map(previousReport.categories.map((c) => [c.categoryId, c.spentInCents]));
    const rows = report.categories.map((c) => {
        const limit = limits.get(period + ':' + c.categoryId) ?? null;
        const old = limits.get(previous + ':' + c.categoryId),
            spent = prior.get(c.categoryId);
        const simulated =
            limit !== null && old !== undefined && spent !== undefined
                ? limit + (old > spent ? old - spent : BigInt(0))
                : null;
        return {
            id: c.categoryId,
            order: c.name,
            name: c.name,
            spent: c.spentInCents.toString(),
            limit: limit?.toString() ?? null,
            simulated: simulated?.toString() ?? null,
        };
    });
    return (
        <>
            <BudgetOverview key={period} period={period} rows={rows} />
        </>
    );
}
