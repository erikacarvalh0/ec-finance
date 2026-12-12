import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { FilterBar, FormField } from '@/components/form-field';
import { INVESTMENT_TYPE_OPTIONS } from '@/components/investments/investment-options';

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
        <FilterBar action="/investments" actions={<Button type="submit">Aplicar filtros</Button>}>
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
            <Select
                name="sort"
                label="Ordenar por"
                defaultValue={filters.sort ?? 'name'}
                options={[
                    { value: 'name', label: 'Nome' },
                    { value: 'balance', label: 'Saldo' },
                    { value: 'valuation', label: 'Data do saldo' },
                ]}
            />
            <FormField label="Pesquisar nome ou produto" wide>
                <Input name="q" type="search" maxLength={100} defaultValue={filters.q ?? ''} />
            </FormField>
            <input type="hidden" name="size" value={size} />
        </FilterBar>
    );
}
