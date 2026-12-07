'use client';

import { Input } from '@erikacarvalho/react/Input';
import { Select } from '@erikacarvalho/react/Select';
import { Button } from '@/components/ecds-v1/compat';
import styles from '@/app/(app)/investments/page.module.css';

type Filters = { q?: string; type?: string; institution?: string; status?: string; sort?: string };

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
        <form action="/investments" className={styles.filters}>
            <Input name="q" label="Buscar" defaultValue={filters.q ?? ''} preventValidation />
            <Select
                name="type"
                label="Tipo"
                defaultValue={filters.type ?? ''}
                options={[
                    { value: '', label: 'Todos' },
                    ...['Renda Fixa', 'Tesouro Direto', 'Renda Variável', 'Outros'].map((value) => ({
                        value,
                        label: value,
                    })),
                ]}
            />
            <Select
                name="institution"
                label="Instituição"
                defaultValue={filters.institution ?? ''}
                options={[{ value: '', label: 'Todas' }, ...institutions.map((value) => ({ value, label: value }))]}
            />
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
                name="sort"
                label="Ordenar por"
                defaultValue={filters.sort ?? 'name'}
                options={[
                    { value: 'name', label: 'Nome' },
                    { value: 'balance', label: 'Saldo' },
                    { value: 'valuation', label: 'Data da avaliação' },
                ]}
            />
            <input type="hidden" name="size" value={size} />
            <Button type="submit">Aplicar filtros</Button>
        </form>
    );
}
