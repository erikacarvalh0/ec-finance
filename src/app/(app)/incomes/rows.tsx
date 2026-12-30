import { IncomeActions } from '@/components/IncomeActions';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import type { RowData } from '@/components/live-list';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';
import { currentMonth } from '@/lib/local-date';
import { INCOME_TYPES } from '@/modules/income/types';
import type { IncomeHistoryRecord } from '@/modules/income/paged-history';
import { incomeOccursIn } from '@/modules/income/recurrence';
import { periodStart } from '@/lib/period';

type Category = { id: string; name: string; color?: string };

/**
 * The month of the row's status, and the one "Marcar como recebidas" applies to: the month being viewed (today's
 * when the list shows every month), or the income's own month when it does not
 * occur then.
 */
function receiveMonth(income: Scheduled, month = currentMonth()) {
    if (incomeOccursIn(income, periodStart(month))) return month;
    return (income.date ?? income.createdAt).toISOString().slice(0, 7);
}

type Scheduled = Pick<IncomeHistoryRecord, 'type' | 'date' | 'createdAt' | 'endsOn' | 'occurrences'>;

/** Received unless something else was recorded for the month (the month ledger's rule). */
function statusIn(income: Scheduled, month: string) {
    return income.occurrences.find(({ dueMonth }) => dueMonth.toISOString().slice(0, 7) === month)?.status ?? 'SETTLED';
}

/** The sum of the table's "Valor" column; an income marked as not received in the row's month is left out. */
export function totalIncomes(incomes: (Scheduled & { amountInCents: bigint })[], viewed?: string) {
    const counted = incomes.filter((income) => statusIn(income, receiveMonth(income, viewed)) !== 'CANCELED');
    return {
        totalInCents: counted.reduce((sum, income) => sum + income.amountInCents, BigInt(0)),
        count: counted.length,
        left: incomes.length - counted.length,
    };
}

/** An incomes history row as plain data: shared by the page and the create action. */
export function incomeRowData(
    income: IncomeHistoryRecord,
    categories: Category[],
    viewed?: string,
): RowData<IncomeHistoryRow> {
    const month = receiveMonth(income, viewed);
    return {
        id: income.id,
        month,
        status: statusIn(income, month),
        date: formatDate(income.date ?? income.createdAt),
        description: income.description ?? income.responsible ?? 'Outra entrada',
        type: INCOME_TYPES.find((item) => item.type === income.type)!.name,
        category: categories.find((category) => category.id === income.categoryId)?.name ?? 'Sem categoria',
        categoryColor: categories.find((category) => category.id === income.categoryId)?.color ?? null,
        amount: formatCurrency(income.amountInCents),
    };
}

/** Incomes history rows with their actions. */
export function buildIncomeRows(
    incomes: IncomeHistoryRecord[],
    { categories, archived, month }: { categories: Category[]; archived: boolean; month?: string },
): IncomeHistoryRow[] {
    const options = categories.map(({ id, name }) => ({ id, name }));
    return incomes.map((income) => ({
        ...incomeRowData(income, categories, month),
        actions: (
            <IncomeActions
                archived={archived}
                categories={options}
                record={{
                    kind: 'income',
                    id: income.id,
                    categoryId: income.categoryId ?? '',
                    amountInCents: income.amountInCents.toString(),
                    type: income.type,
                    responsible: income.responsible ?? '',
                    description: income.description ?? '',
                    date: income.date?.toISOString().slice(0, 10) ?? '',
                    endsOn: income.endsOn?.toISOString().slice(0, 10) ?? '',
                }}
            />
        ),
    }));
}
