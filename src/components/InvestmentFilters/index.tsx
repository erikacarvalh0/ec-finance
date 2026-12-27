import { Input, Select } from '@/components/ecds-v1/compat';
import { FilterBar, FormField } from '@/components/form-field';
import { INVESTMENT_TYPE_OPTIONS } from '@/components/investments/investment-options';
import { chosenLabel } from '@/components/finance/select-options';

const SORT_OPTIONS = [
    { value: 'name', label: 'Nome' },
    { value: 'balance', label: 'Saldo' },
    { value: 'valuation', label: 'Data do saldo' },
];

type Filters = { q?: string; type?: string; institution?: string; status?: string; sort?: string };

/** The portfolio table's filters, laid out like the expense filters. */
export function InvestmentFilters({
    filters,
    institutions,
    size,
}: {
    filters: Filters;
    institutions: string[];
    size: number;
}) {
    return (
        <FilterBar
            action="/investments"
            summary={[
                filters.status,
                chosenLabel(INVESTMENT_TYPE_OPTIONS, filters.type),
                filters.institution,
                filters.q && `"${filters.q}"`,
                `Por ${(chosenLabel(SORT_OPTIONS, filters.sort) ?? 'Nome').toLowerCase()}`,
            ]}
        >
            <Select
                name="status"
                label="Status"
                defaultValue={filters.status ?? ''}
                options={[
                    { value: '', label: 'Todos' },
                    ...['Ativo', 'Vencendo', 'Vencido', 'Arquivado'].map((value) => ({ value, label: value })),
                ]}
            />
            <Select
                name="type"
                label="Tipo"
                defaultValue={filters.type ?? ''}
                options={[{ value: '', label: 'Todos' }, ...INVESTMENT_TYPE_OPTIONS]}
            />
            <Select
                name="institution"
                label="Instituição"
                defaultValue={filters.institution ?? ''}
                options={[{ value: '', label: 'Todas' }, ...institutions.map((value) => ({ value, label: value }))]}
            />
            <Select name="sort" label="Ordenar por" defaultValue={filters.sort ?? 'name'} options={SORT_OPTIONS} />
            <FormField label="Pesquisar nome ou produto" wide>
                <Input name="q" type="search" maxLength={100} defaultValue={filters.q ?? ''} />
            </FormField>
            <input type="hidden" name="size" value={size} />
        </FilterBar>
    );
}
