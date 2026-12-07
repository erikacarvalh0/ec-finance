import { MonthSelector } from '@/components/dashboard/month-selector';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { HistoryQuery } from '@/modules/income/paged-history';
import styles from './index.module.css';
import { IncomeHistoryTable } from './table';
import { categoryOptions, INCOME_TYPE_OPTIONS } from '@/components/finance/select-options';
import { FilterBar, FormField } from '@/components/form-field';

export type IncomeHistoryRow = {
    id: string;
    date: string;
    description: string;
    type: string;
    category: string;
    amount: string;
    actions: ReactNode;
};

export function IncomeHistory({
    filters,
    categories,
    rows,
    page,
    pages,
    hasActive,
    hasArchived,
}: {
    filters: HistoryQuery;
    categories: Array<{ id: string; name: string }>;
    rows: IncomeHistoryRow[];
    page: number;
    pages: number;
    hasActive: boolean;
    hasArchived: boolean;
}) {
    function href(target: number) {
        const query = new URLSearchParams();
        for (const key of ['type', 'search', 'month', 'categoryId'] as const) {
            const value = filters[key];
            if (value) query.set(key, value);
        }
        if (filters.archived) query.set('view', 'archived');
        query.set('page', String(target));
        return '/incomes?' + query.toString();
    }
    const first = Math.max(1, Math.min(page - 2, pages - 4));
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
            <FilterBar action="/incomes" actions={<Button type="submit">Aplicar filtros</Button>}>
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
            <IncomeHistoryTable rows={rows} />
            {pages > 1 && (
                <nav aria-label="Paginação de entradas" className={styles['income-history__pagination']}>
                    {page > 1 && <Link href={href(page - 1)}>Anterior</Link>}
                    {Array.from({ length: Math.min(5, pages) }, (_, index) => first + index).map((number) => (
                        <Link key={number} href={href(number)} aria-current={number === page ? 'page' : undefined}>
                            {number}
                        </Link>
                    ))}
                    {page < pages && <Link href={href(page + 1)}>Próxima</Link>}
                </nav>
            )}
        </section>
    );
}
