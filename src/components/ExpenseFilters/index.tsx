'use client';

import { Input, Select } from '@/components/ecds-v1/compat';
import { FilterBar, FormField } from '@/components/form-field';
import { PeriodFilter, rangeLabel, validPeriod } from '@/components/form-field/period-filter';
import {
    categoryOptions,
    chosenLabel,
    EXPENSE_TYPE_OPTIONS,
    PAYMENT_METHOD_OPTIONS,
} from '@/components/finance/select-options';
import type { MonthRange } from '@/lib/month-range';

const STATUS_OPTIONS = [
    { value: '', label: 'Todos' },
    { value: 'PENDING', label: 'Pendente' },
    { value: 'SETTLED', label: 'Paga' },
    { value: 'CANCELED', label: 'Cancelada' },
];

export function ExpenseFilters({
    archived,
    search,
    type,
    paymentMethod,
    range,
    categoryId,
    categories = [],
    status,
}: {
    archived: boolean;
    search: string;
    type?: string;
    paymentMethod?: string;
    range: MonthRange;
    categoryId?: string;
    categories?: Array<{ id: string; name: string }>;
    status?: string;
}) {
    return (
        <FilterBar
            action="/expenses"
            onSubmit={(event) => {
                if (!validPeriod(event.currentTarget)) event.preventDefault();
            }}
            summary={[
                rangeLabel(range),
                chosenLabel(STATUS_OPTIONS, status),
                chosenLabel(EXPENSE_TYPE_OPTIONS, type),
                chosenLabel(categoryOptions(categories), categoryId),
                chosenLabel(PAYMENT_METHOD_OPTIONS, paymentMethod),
                search && `"${search}"`,
            ]}
        >
            {archived && <input type="hidden" name="view" value="archived" />}
            <Select name="status" label="Status" defaultValue={status ?? ''} options={STATUS_OPTIONS} />
            <PeriodFilter range={range} />
            <Select
                name="type"
                label="Tipo"
                defaultValue={type ?? ''}
                options={[{ value: '', label: 'Todos' }, ...EXPENSE_TYPE_OPTIONS]}
            />
            <Select
                name="categoryId"
                label="Categoria"
                defaultValue={categoryId ?? ''}
                options={[{ value: '', label: 'Todas' }, ...categoryOptions(categories)]}
            />
            <Select
                name="paymentMethod"
                label="Forma de pagamento"
                defaultValue={paymentMethod ?? ''}
                options={[{ value: '', label: 'Todas' }, ...PAYMENT_METHOD_OPTIONS]}
            />
            <FormField label="Pesquisar descrição" wide>
                <Input name="search" type="search" maxLength={100} defaultValue={search} />
            </FormField>
        </FilterBar>
    );
}
