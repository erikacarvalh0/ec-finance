'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Select } from '@/components/ecds-v1/compat';
import { parseReportMonthRange } from '@/modules/reports/filters';
import styles from '@/app/(app)/reports/page.module.css';
import { categoryOptions } from '@/components/finance/select-options';
import { FilterBar } from '@/components/form-field';
import { MonthField } from '@/components/form-field/month-field';
export function ReportControls({
    from,
    to,
    category,
    categories,
    invalid,
}: {
    from: string;
    to: string;
    category: string;
    categories: { id: string; name: string }[];
    invalid: boolean;
}) {
    const router = useRouter(),
        [start, setStart] = useState(from),
        [end, setEnd] = useState(to),
        [selected, setSelected] = useState(category),
        [error, setError] = useState(invalid ? 'Período inválido. Exibindo o período padrão.' : '');
    const dirty = start !== from || end !== to || selected !== category;
    return (
        <>
            <FilterBar
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    try {
                        if (!start || !end) throw Error();
                        parseReportMonthRange({ from: start, to: end });
                        setError('');
                        router.push('/reports?' + new URLSearchParams({ from: start, to: end, category: selected }));
                    } catch {
                        setError('Informe os dois meses em ordem cronológica, com intervalo máximo de 12 meses.');
                    }
                }}
                actions={<Button type="submit">Aplicar filtros</Button>}
            >
                <MonthField
                    label="Mês inicial"
                    value={start}
                    onChange={setStart}
                    emptyLabel="Selecione"
                    required
                    invalid={Boolean(error)}
                    describedBy={error ? 'report-range-error' : undefined}
                />
                <MonthField
                    label="Mês final"
                    value={end}
                    onChange={setEnd}
                    emptyLabel="Selecione"
                    required
                    invalid={Boolean(error)}
                    describedBy={error ? 'report-range-error' : undefined}
                />
                <Select
                    name="category"
                    label="Categoria"
                    value={selected}
                    onValueChange={setSelected}
                    options={[
                        { value: '', label: 'Todas' },
                        { value: 'uncategorized', label: 'Sem categoria' },
                        ...categoryOptions(categories),
                    ]}
                />
            </FilterBar>
            {dirty && <p role="status">Alterações pendentes. Aplique os filtros para atualizar o relatório.</p>}
            {error && (
                <p id="report-range-error" role="alert" className={styles.error}>
                    {error}
                </p>
            )}
        </>
    );
}
/** "Exportar CSV" in a card header: downloads the same rows the card shows. */
export function ExportButton({ href, label }: { href: string; label: string }) {
    return (
        <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={label}
            onClick={() => window.location.assign(href)}
        >
            Exportar CSV
        </Button>
    );
}
