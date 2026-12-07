import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { BudgetsSection } from '@/components/dashboard/budgets-section';
import { CardPurchasesSection } from '@/components/dashboard/card-purchases-section';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { FixedExpensesSection } from '@/components/dashboard/fixed-expenses-section';
import { ForecastSection } from '@/components/dashboard/forecast-section';
import { IndicatorsSection, OverviewSection } from '@/components/dashboard/overview-section';
import { SectionSkeleton } from '@/components/layout/page-skeleton';
import { auth } from '@/lib/auth';
import { periodKey, type DashboardScope } from '@/modules/dashboard/queries';
import { currentMonthStart } from '@/lib/local-date';

export const dynamic = 'force-dynamic';

/**
 * The header renders right after auth; every data section streams in on its
 * own Suspense boundary, so a slow query no longer blocks the whole page.
 */
export default async function DashboardPage({
    searchParams,
}: {
    searchParams: Promise<{ month?: string | string[] }>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const thisMonth = currentMonthStart();
    const requested = (await searchParams).month;
    const valid = typeof requested === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested);
    const scope: DashboardScope = {
        userId: session.user.id,
        year: valid ? Number(requested.slice(0, 4)) : thisMonth.getUTCFullYear(),
        month: valid ? Number(requested.slice(5)) : thisMonth.getUTCMonth() + 1,
    };

    return (
        <div data-full-bleed className={dashboardStyles.main}>
            <div className={dashboardStyles.dashboard}>
                <DashboardHeader
                    name={session.user.name ?? session.user.email}
                    month={periodKey(scope.year, scope.month)}
                />
                <Suspense fallback={<SectionSkeleton height={140} />}>
                    <OverviewSection {...scope} />
                </Suspense>
                <Suspense fallback={<SectionSkeleton height={360} />}>
                    <IndicatorsSection {...scope} />
                </Suspense>
                <section className={overviewStyles['dashboard-overview']} aria-label="Planejamento e acompanhamento financeiro">
                    <Suspense fallback={<SectionSkeleton height={420} />}>
                        <ForecastSection {...scope} />
                    </Suspense>
                    <div className={overviewStyles['dashboard-overview__tracking']}>
                        <Suspense fallback={<SectionSkeleton height={280} />}>
                            <BudgetsSection {...scope} />
                        </Suspense>
                        <Suspense fallback={<SectionSkeleton height={280} />}>
                            <FixedExpensesSection {...scope} />
                        </Suspense>
                        <Suspense fallback={<SectionSkeleton height={280} />}>
                            <CardPurchasesSection {...scope} />
                        </Suspense>
                    </div>
                </section>
            </div>
        </div>
    );
}
