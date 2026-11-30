import { listCategories } from '@/modules/categories/service';
import { Page } from '@/components/Page';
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
import { IncomeActions } from '@/components/IncomeActions';
import { parseIncomeArchiveView } from '@/modules/income/archive-view';

export const dynamic = 'force-dynamic';

const currency = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
});

export default async function IncomesPage({
    searchParams,
}: {
    searchParams: Promise<{ type?: string; search?: string; page?: string; month?: string; categoryId?: string; view?: string }>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const params = await searchParams;
    const validType = ['SALARY', 'RECURRING', 'OTHER'].includes(params.type ?? '')
        ? params.type as 'SALARY' | 'RECURRING' | 'OTHER'
        : undefined;
    const search = (params.search ?? '').slice(0, 100).trim();
    const [activeCount, archivedCount] = await Promise.all([
        prisma.income.count({ where: { userId: session.user.id, archivedAt: null } }),
        prisma.income.count({ where: { userId: session.user.id, archivedAt: { not: null } } }),
    ]);
    const archived = archivedCount > 0 && (parseIncomeArchiveView(params.view) || activeCount === 0);
    const filters = { type: validType, search, archived, month: /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? '') ? params.month : undefined, categoryId: params.categoryId?.slice(0, 200), page: params.page };
    const { incomes, page, pages } = await getPagedIncomeHistory(prisma, session.user.id, filters);

    const [categories, summary, charts] = await Promise.all([
        listCategories(prisma, session.user.id, 'INCOME'),
        getIncomeSummary(prisma, session.user.id),
        getIncomeCharts(prisma, session.user.id),
    ]);

    return (
        <Page>
            <div className={`finance-page ${styles['incomes-page']}`}>
            <IncomeHeader categories={categories.map(({ id, name }) => ({ id, name }))} />
            <IncomeSummary summary={summary} />
            <IncomeCharts data={charts} />
            <IncomeHistory hasActive={activeCount > 0} hasArchived={archivedCount > 0} filters={filters} categories={categories} page={page} pages={pages} rows={incomes.map(income => ({
                id: income.id,
                date: (income.date ?? income.createdAt).toLocaleDateString('pt-BR', { timeZone: 'UTC' }),
                description: income.description ?? income.responsible ?? (income.type === 'SALARY' ? 'Salário' : 'Outra entrada'),
                type: income.type === 'RECURRING' ? 'Recorrente' : income.type === 'SALARY' ? 'Salário' : 'Eventual',
                category: categories.find(category => category.id === income.categoryId)?.name ?? 'Sem categoria',
                amount: currency.format(Number(income.amountInCents) / 100),
                actions: <IncomeActions archived={archived} categories={categories.map(({ id, name }) => ({ id, name }))} record={{
                    kind: 'income', id: income.id, categoryId: income.categoryId ?? '',
                    amountInCents: income.amountInCents.toString(), type: income.type,
                    responsible: income.responsible ?? '', description: income.description ?? '',
                    date: income.date?.toISOString().slice(0, 10) ?? '', endsOn: income.endsOn?.toISOString().slice(0, 10) ?? '',
                }} />,
            }))} />
            </div>
        </Page>
    );
}
