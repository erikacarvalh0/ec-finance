import type { Income } from '@prisma/client';
import { IncomeActions } from '@/components/IncomeActions';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import type { RowData } from '@/components/live-list';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';

type Category = { id: string; name: string; color?: string };

/** An incomes history row as plain data: shared by the page and the create action. */
export function incomeRowData(income: Income, categories: Category[]): RowData<IncomeHistoryRow> {
    return {
        id: income.id,
        date: formatDate(income.date ?? income.createdAt),
        description: income.description ?? income.responsible ?? 'Outra entrada',
        type: income.type === 'RECURRING' ? 'Recorrente' : 'Eventual',
        category: categories.find((category) => category.id === income.categoryId)?.name ?? 'Sem categoria',
        categoryColor: categories.find((category) => category.id === income.categoryId)?.color ?? null,
        amount: formatCurrency(income.amountInCents),
    };
}

/** Incomes history rows with their actions. */
export function buildIncomeRows(
    incomes: Income[],
    { categories, archived }: { categories: Category[]; archived: boolean },
): IncomeHistoryRow[] {
    const options = categories.map(({ id, name }) => ({ id, name }));
    return incomes.map((income) => ({
        ...incomeRowData(income, categories),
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
