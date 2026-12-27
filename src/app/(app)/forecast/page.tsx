import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { getUserLedger } from '@/modules/ledger/repository';
import { PlanningView, type PlanningMonth } from '@/components/finance/planning-view';
import { currentMonthStart } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';

export const metadata: Metadata = { title: 'Planejamento | Finance' };

export const dynamic = 'force-dynamic';

/** Months before the current one, shown as what already happened. */
const PAST_MONTHS = 6;

export default async function ForecastPage() {
    const user = await requirePageUser();

    const thisMonth = currentMonthStart(new Date());
    const start = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - PAST_MONTHS, 1));
    // The same month ledger as Visão geral, Despesas, Entradas and Relatórios, plus the fixed
    // purchases expected in the card invoices not imported yet.
    const ledger = await getUserLedger(prisma, user.id, start, 24, { expectFixedFrom: thisMonth });

    const months: PlanningMonth[] = ledger.map((month, index) => ({
        period: month.period,
        incomeInCents: month.incomeTotalInCents.toString(),
        expenseInCents: month.expenseTotalInCents.toString(),
        balanceInCents: month.balanceInCents.toString(),
        when: index < PAST_MONTHS ? 'past' : index === PAST_MONTHS ? 'current' : 'future',
        incomes: month.incomes.map((item) => ({
            key: item.key,
            description: item.description,
            amountInCents: item.effectiveAmountInCents.toString(),
            status: item.status,
        })),
        expenses: month.expenses.map((item) => ({
            key: item.key,
            description:
                item.description +
                (item.installmentCount > 1 ? ` (${item.installmentNumber}/${item.installmentCount})` : ''),
            amountInCents: item.effectiveAmountInCents.toString(),
            status: item.status,
            imported: item.source === 'IMPORTED' && !item.expected,
            expected: item.expected,
            invoiceHref:
                item.invoice && !item.expected
                    ? `/cards/${encodeURIComponent(item.invoice.cardId)}/invoices/${item.invoice.period}`
                    : undefined,
        })),
    }));

    return (
        <div className="finance-page">
            <PlanningView months={months} />
        </div>
    );
}
