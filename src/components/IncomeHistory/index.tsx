import { MonthSelector } from '@/components/dashboard/month-selector';
import { Input, Select } from '@/components/ecds-v1/compat';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { HistoryQuery } from '@/modules/income/paged-history';
import styles from './index.module.css';
import { IncomeHistoryTable } from './table';
import type { OccurrenceStatus } from '@/components/finance/occurrence-status';
import { categoryOptions, chosenLabel, INCOME_TYPE_OPTIONS } from '@/components/finance/select-options';
import { FilterBar, FormField } from '@/components/form-field';
import { TableFooter } from '@/components/table-footer';
import { TableTotal } from '@/components/table-footer/table-total';
import { formatMonth } from '@/lib/format';

export type IncomeHistoryRow = {
    id: string;
    /** The month `status` is about, and the one "Marcar como recebidas" applies to (YYYY-MM). */
    month: string;
    status: OccurrenceStatus;
    date: string;
    description: string;
    type: string;
    category: string;
    /** The category's own color (see CategoryBadge); null without a category. */
    categoryColor?: string | null;
    amount: string;
    actions: ReactNode;
};

export function IncomeHistory({
    filters,
    categories,
    rows,
    page,
    size,
    total,
    sum,
    hasActive,
    hasArchived,
}: {
    filters: HistoryQuery;
    categories: Array<{ id: string; name: string }>;
    rows: IncomeHistoryRow[];
    page: number;
    size: number;
    total: number;
    /** The total of every income the filters find, not only of this page. */
    sum: { totalInCents: bigint; count: number; left: number };
    hasActive: boolean;
    hasArchived: boolean;
}) {
    const query = new URLSearchParams();
    for (const key of ['type', 'search', 'month', 'categoryId'] as const) {
        const value = filters[key];
        if (value) query.set(key, value);
    }
    if (filters.archived) query.set('view', 'archived');
    return (
        <section className={styles['income-history']} aria-labelledby="income-history-title">
            <header>
                <h2 id="income-history-title">{filters.archived ? 'Entradas arquivadas' : 'Histórico de entradas'}</h2>
                {(filters.archived ? hasActive : hasArchived) && (
                    <Link href={filters.archived ? '/incomes' : '/incomes?view=archived'}>
                        {filters.archived ? 'Entradas ativas' : 'Entradas arquivadas'}
                    </Link>
                )}
            </header>
            <FilterBar
                action="/incomes"
                summary={[
                    filters.month && formatMonth(filters.month),
                    chosenLabel(INCOME_TYPE_OPTIONS, filters.type),
                    chosenLabel(categoryOptions(categories), filters.categoryId),
                    filters.search && `"${filters.search}"`,
                ]}
            >
                {filters.size && <input type="hidden" name="size" value={size} />}
                {filters.archived && <input type="hidden" name="view" value="archived" />}
                <MonthSelector key={filters.month ?? ''} month={filters.month ?? ''} filter />
                <Select
                    name="type"
                    label="Tipo"
                    defaultValue={filters.type ?? ''}
                    options={[{ value: '', label: 'Todos' }, ...INCOME_TYPE_OPTIONS]}
                />
                <Select
                    name="categoryId"
                    label="Categoria"
                    defaultValue={filters.categoryId ?? ''}
                    options={[{ value: '', label: 'Todas' }, ...categoryOptions(categories)]}
                />
                <FormField label="Pesquisar descrição" wide>
                    <Input name="search" type="search" maxLength={100} defaultValue={filters.search ?? ''} />
                </FormField>
            </FilterBar>
            <IncomeHistoryTable
                rows={rows}
                categories={filters.archived ? undefined : categories.map(({ id, name }) => ({ id, name }))}
            />
            <TableTotal
                {...sum}
                noun={['entrada', 'entradas']}
                paged={total > size}
                leftNoun={['não recebida não entra', 'não recebidas não entram']}
            />
            <TableFooter
                label="Paginação de entradas"
                noun="entradas"
                total={total}
                page={page}
                size={size}
                url={'/incomes?' + query}
            />
        </section>
    );
}
