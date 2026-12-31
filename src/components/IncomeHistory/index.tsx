'use client';

import { PeriodFilter, rangeLabel, validPeriod } from '@/components/form-field/period-filter';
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
import type { MonthRange } from '@/lib/month-range';

export type IncomeHistoryRow = {
    /** The income in one month; `sourceId` is the income itself. */
    id: string;
    sourceId: string;
    /** The month it is in, which `status` is about (YYYY-MM). */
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
    range,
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
    range: MonthRange;
    categories: Array<{ id: string; name: string; color?: string }>;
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
    const { option, from, to } = range;
    if (option) query.set('period', option);
    if (option === 'custom') {
        query.set('from', from);
        query.set('to', to);
    }
    if (!option) query.set('month', from);
    for (const key of ['type', 'search', 'categoryId'] as const) {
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
                onSubmit={(event) => {
                    if (!validPeriod(event.currentTarget)) event.preventDefault();
                }}
                summary={[
                    rangeLabel(range),
                    chosenLabel(INCOME_TYPE_OPTIONS, filters.type),
                    chosenLabel(categoryOptions(categories), filters.categoryId),
                    filters.search && `"${filters.search}"`,
                ]}
            >
                {filters.size && <input type="hidden" name="size" value={size} />}
                {filters.archived && <input type="hidden" name="view" value="archived" />}
                <PeriodFilter key={`${option} ${from} ${to}`} range={range} />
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
            <IncomeHistoryTable rows={rows} categories={filters.archived ? undefined : categories} />
            <TableTotal
                totalInCents={sum.totalInCents}
                count={sum.count}
                left={sum.left}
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
