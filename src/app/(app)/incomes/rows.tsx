import type { Income } from '@prisma/client';
import { IncomeActions } from '@/components/IncomeActions';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import type { RowData } from '@/components/live-list';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';
import { currentMonth } from '@/lib/local-date';
import { INCOME_TYPES } from '@/modules/income/types';
import { incomeOccursIn } from '@/modules/income/recurrence';

type Category = { id: string; name: string; color?: string };

/**
 * The month "Marcar como recebidas" applies to: the month being viewed (today's
 * when the list shows every month), or the income's own month when it does not
 * occur then.
 */
function receiveMonth(income: Income, month = currentMonth()) {
    if (incomeOccursIn(income, new Date(month + '-01T00:00:00Z'))) return month;
    return (income.date ?? income.createdAt).toISOString().slice(0, 7);
}

/** An incomes history row as plain data: shared by the page and the create action. */
export function incomeRowData(income: Income, categories: Category[], month?: string): RowData<IncomeHistoryRow> {
    return {
        id: income.id,
        month: receiveMonth(income, month),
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
    incomes: Income[],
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
