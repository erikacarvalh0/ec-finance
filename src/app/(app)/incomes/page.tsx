import { listCategories } from '@/modules/categories/service';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getPagedIncomeHistory } from '@/modules/income/paged-history';
import { IncomeHistory } from '@/components/IncomeHistory';
import { IncomeCharts } from '@/components/IncomeCharts';
import { getIncomeCharts } from '@/modules/income/charts';
import { IncomeSummary } from '@/components/IncomeSummary';
import { getIncomeSummary } from '@/modules/income/summary';
import { IncomeHeader } from '@/components/IncomeHeader';
import styles from './page.module.css';
import { buildIncomeRows } from './rows';
import { parseIncomesView, type IncomesSearchParams } from './view';

export const dynamic = 'force-dynamic';

export default async function IncomesPage({
    searchParams,
}: {
    searchParams: Promise<IncomesSearchParams>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const { filters: view, archiveRequested } = parseIncomesView(await searchParams);
    const [activeCount, archivedCount] = await Promise.all([
        prisma.income.count({ where: { userId: session.user.id, archivedAt: null } }),
        prisma.income.count({ where: { userId: session.user.id, archivedAt: { not: null } } }),
    ]);
    const archived = archivedCount > 0 && (archiveRequested || activeCount === 0);
    const filters = { ...view, archived };
    const { incomes, page, pages } = await getPagedIncomeHistory(prisma, session.user.id, filters);

    const [categories, summary, charts] = await Promise.all([
        listCategories(prisma, session.user.id, 'INCOME'),
        getIncomeSummary(prisma, session.user.id),
        getIncomeCharts(prisma, session.user.id),
    ]);

    return (
        <>
            <div className={`finance-page ${styles['incomes-page']}`}>
            <IncomeHeader categories={categories.map(({ id, name }) => ({ id, name }))} />
            <IncomeSummary summary={summary} />
            <IncomeCharts data={charts} />
            <IncomeHistory hasActive={activeCount > 0} hasArchived={archivedCount > 0} filters={filters} categories={categories} page={page} pages={pages} rows={buildIncomeRows(incomes, { categories, archived })} />
            </div>
        </>
    );
}
