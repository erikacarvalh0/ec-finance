import type { Metadata } from 'next';
import { listCategories } from '@/modules/categories/service';
import { prisma } from '@/lib/prisma';
import { getPagedIncomeHistory, listIncomesToTotal } from '@/modules/income/paged-history';
import { IncomeHistory } from '@/components/IncomeHistory';
import { IncomeCharts } from '@/components/IncomeCharts';
import { IncomeSummary } from '@/components/IncomeSummary';
import { getIncomeOverview } from '@/modules/income/overview';
import { IncomeHeader } from '@/components/IncomeHeader';
import styles from './page.module.css';
import { buildIncomeRows, totalIncomes } from './rows';
import { parseIncomesView, type IncomesSearchParams } from './view';
import { requirePageUser } from '@/lib/auth/require-user';

export const metadata: Metadata = { title: 'Entradas | Finance' };

export const dynamic = 'force-dynamic';

export default async function IncomesPage({ searchParams }: { searchParams: Promise<IncomesSearchParams> }) {
    const user = await requirePageUser();

    const { filters: view, archiveRequested } = parseIncomesView(await searchParams);
    const [activeCount, archivedCount] = await Promise.all([
        prisma.income.count({ where: { userId: user.id, archivedAt: null } }),
        prisma.income.count({ where: { userId: user.id, archivedAt: { not: null } } }),
    ]);
    const archived = archivedCount > 0 && (archiveRequested || activeCount === 0);
    const filters = { ...view, archived };
    const { incomes, page, size, total } = await getPagedIncomeHistory(prisma, user.id, filters);

    const [categories, { summary, charts }, filtered] = await Promise.all([
        listCategories(prisma, user.id, 'INCOME'),
        getIncomeOverview(prisma, user.id),
        listIncomesToTotal(prisma, user.id, filters),
    ]);

    return (
        <>
            <div className={`finance-page ${styles['incomes-page']}`}>
                <IncomeHeader categories={categories.map(({ id, name }) => ({ id, name }))} />
                <IncomeSummary summary={summary} />
                <IncomeCharts data={charts} />
                <IncomeHistory
                    hasActive={activeCount > 0}
                    hasArchived={archivedCount > 0}
                    filters={filters}
                    categories={categories}
                    page={page}
                    size={size}
                    total={total}
                    sum={totalIncomes(filtered, filters.month)}
                    rows={buildIncomeRows(incomes, { categories, archived, month: filters.month })}
                />
            </div>
        </>
    );
}
