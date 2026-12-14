import { prisma } from '@/lib/prisma';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { isOccurrenceOverdue } from '@/modules/forecast/overdue';
import { ForecastDetails } from '@/components/finance/forecast-details';
import { ForecastScenario } from '@/components/finance/forecast-scenario';
import { currentMonth, currentMonthStart } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { DevelopmentNotice } from '@/components/notice';

export const dynamic = 'force-dynamic';

export default async function ForecastPage() {
    const user = await requirePageUser();

    const today = new Date();
    const thisMonth = currentMonthStart(today);
    const start = new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - 6, 1));
    const months = await getUserCashflowForecast(prisma, user.id, start, 24);

    return (
        <>
            <div className="finance-page">
                <DevelopmentNotice area="Planejamento" />
                <ForecastScenario
                    history={months.slice(0, 6).map((month) => ({
                        period: `${month.year}-${String(month.month).padStart(2, '0')}`,
                        incomeInCents: month.incomeTotalInCents.toString(),
                        expenseInCents: month.expenseTotalInCents.toString(),
                    }))}
                    months={months.slice(6).map((month) => ({
                        period: `${month.year}-${String(month.month).padStart(2, '0')}`,
                        incomeInCents: month.incomeTotalInCents.toString(),
                        expenseInCents: month.expenseTotalInCents.toString(),
                    }))}
                />
                <ForecastDetails
                    initialPeriod={currentMonth(today)}
                    months={months.slice(0, 12).map((month) => ({
                        period: `${month.year}-${String(month.month).padStart(2, '0')}`,
                        expense: month.expenseTotalInCents.toString(),
                        income: month.incomeTotalInCents.toString(),
                        balance: month.balanceInCents.toString(),
                        paid: month.settledExpenseInCents.toString(),
                        pendingExpense: month.pendingExpenseInCents.toString(),
                        received: month.settledIncomeInCents.toString(),
                        pendingIncome: month.pendingIncomeInCents.toString(),
                        expenses: month.expenses.map((item) => ({
                            key: item.key,
                            sourceId: item.sourceId,
                            imported: item.source === 'IMPORTED',
                            invoice: item.invoice && {
                                href: `/cards/${encodeURIComponent(item.invoice.cardId)}/invoices/${item.invoice.period}`,
                                paid: item.status === 'SETTLED',
                            },
                            description:
                                item.description +
                                (item.installmentCount > 1
                                    ? ` (${item.installmentNumber}/${item.installmentCount})`
                                    : ''),
                            planned: item.amountInCents.toString(),
                            status: item.status,
                            overdue: isOccurrenceOverdue(item.status, item.dueDate, today),
                        })),
                        incomes: month.incomes.map((item) => ({
                            key: item.key,
                            sourceId: item.sourceId,
                            description: item.description,
                            planned: item.amountInCents.toString(),
                            status: item.status,
                            overdue: false,
                        })),
                    }))}
                />
            </div>
        </>
    );
}
