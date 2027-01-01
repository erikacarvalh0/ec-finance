import { IncomeActions } from '@/components/IncomeActions';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import type { RowData } from '@/components/live-list';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';
import { INCOME_TYPES } from '@/modules/income/types';
import type { IncomeHistoryEntry } from '@/modules/income/paged-history';

type Category = { id: string; name: string; color?: string };

/** An incomes history row as plain data: shared by the page and the create action. */
export function incomeRowData(
    { income, month, status, date, amountInCents }: IncomeHistoryEntry,
    categories: Category[],
): RowData<IncomeHistoryRow> {
    const category = categories.find((item) => item.id === income.categoryId);
    return {
        // Under the income's id, so a change to it reaches every month on screen (see live-list).
        id: `${income.id}:${month}`,
        sourceId: income.id,
        month,
        status,
        date: formatDate(date),
        description: income.description ?? income.responsible ?? 'Outra entrada',
        type: INCOME_TYPES.find((item) => item.type === income.type)!.name,
        category: category?.name ?? 'Sem categoria',
        categoryColor: category?.color ?? null,
        amount: formatCurrency(amountInCents),
    };
}

/** Incomes history rows with their actions. */
export function buildIncomeRows(
    entries: IncomeHistoryEntry[],
    { categories, archived }: { categories: Category[]; archived: boolean },
): IncomeHistoryRow[] {
    const options = categories.map(({ id, name }) => ({ id, name }));
    return entries.map(({ income, ...entry }) => ({
        ...incomeRowData({ income, ...entry }, categories),
        actions: (
            <IncomeActions
                archived={archived}
                categories={options}
                record={{
                    kind: 'income',
                    id: income.id,
                    month: entry.month,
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
