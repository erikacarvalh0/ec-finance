import type { Metadata } from 'next';
import { Suspense } from 'react';
import dashboardStyles from '@/components/DashboardLayout/index.module.css';
import overviewStyles from '@/components/dashboard/overview-details.module.css';
import { BudgetsSection } from '@/components/dashboard/budgets-section';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { FixedExpensesSection } from '@/components/dashboard/fixed-expenses-section';
import { ForecastSection } from '@/components/dashboard/forecast-section';
import { GoalsSection } from '@/components/dashboard/goals-section';
import { IndicatorsSection, OverviewSection } from '@/components/dashboard/overview-section';
import { PaymentNotices } from '@/components/cards/payment-notices';
import { SectionSkeleton } from '@/components/layout/page-skeleton';
import { periodKey, type DashboardScope } from '@/modules/dashboard/queries';
import { currentMonthStart } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';

export const metadata: Metadata = { title: 'Visão geral | Finance' };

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
    const user = await requirePageUser();

    const thisMonth = currentMonthStart();
    const requested = (await searchParams).month;
    const valid = typeof requested === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested);
    const scope: DashboardScope = {
        userId: user.id,
        year: valid ? Number(requested.slice(0, 4)) : thisMonth.getUTCFullYear(),
        month: valid ? Number(requested.slice(5)) : thisMonth.getUTCMonth() + 1,
    };

    return (
        <div data-full-bleed className={dashboardStyles.main}>
            <div className={dashboardStyles.dashboard}>
                <DashboardHeader name={user.name ?? user.email} month={periodKey(scope.year, scope.month)} />
                <Suspense fallback={null}>
                    <PaymentNotices userId={user.id} period={periodKey(scope.year, scope.month)} />
                </Suspense>
                <Suspense fallback={<SectionSkeleton height={140} />}>
                    <OverviewSection {...scope} />
                </Suspense>
                <Suspense fallback={<SectionSkeleton height={360} />}>
                    <IndicatorsSection {...scope} />
                </Suspense>
                <section
                    className={overviewStyles['dashboard-overview']}
                    aria-label="Planejamento e acompanhamento financeiro"
                >
                    <div className={overviewStyles['dashboard-overview__tracking']}>
                        <Suspense fallback={<SectionSkeleton height={280} />}>
                            <BudgetsSection {...scope} />
                        </Suspense>
                        <Suspense fallback={<SectionSkeleton height={280} />}>
                            <FixedExpensesSection {...scope} />
                        </Suspense>
                        <Suspense fallback={<SectionSkeleton height={280} />}>
                            <GoalsSection userId={user.id} />
                        </Suspense>
                    </div>
                    <Suspense fallback={<SectionSkeleton height={420} />}>
                        <ForecastSection {...scope} />
                    </Suspense>
                </section>
            </div>
        </div>
    );
}
