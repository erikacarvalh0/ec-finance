import { MonthSelector } from '@/components/MonthSelector';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { HistoryQuery } from '@/modules/income/paged-history';
import styles from './index.module.css';

export type IncomeHistoryRow = { id: string; date: string; description: string; type: string; category: string; amount: string; actions: ReactNode };

export function IncomeHistory({ filters, categories, rows, page, pages, hasActive, hasArchived }: {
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
                {(filters.archived ? hasActive : hasArchived) && <Link href={filters.archived ? '/incomes' : '/incomes?view=archived'}>{filters.archived ? 'Entradas ativas' : 'Entradas arquivadas'}</Link>}
            </header>
            <form action="/incomes" className={styles['income-history__filters']}>
                {filters.archived && <input type="hidden" name="view" value="archived" />}
                <MonthSelector key={filters.month ?? ""} month={filters.month ?? ""} filter />
                <label>Tipo<Select name="type" defaultValue={filters.type ?? ''}><option value="">Todos</option><option value="SALARY">Salário</option><option value="RECURRING">Recorrente</option><option value="OTHER">Eventual</option></Select></label>
                <label>Categoria<Select name="categoryId" defaultValue={filters.categoryId ?? ''}><option value="">Todas</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></label>
                <label>Pesquisar descrição<Input name="search" type="search" maxLength={100} defaultValue={filters.search ?? ""} /></label>
                <Button type="submit">Aplicar filtros</Button>
            </form>
            {rows.length ? <div className={styles['income-history__scroll']}><table>
                <thead><tr>{['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor', 'Ações'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{rows.map(row => <tr key={row.id}><td>{row.date}</td><td>{row.description}</td><td>{row.type}</td><td><small>{row.category}</small></td><td>{row.amount}</td><td>{row.actions}</td></tr>)}</tbody>
            </table></div> : <p>Nenhuma entrada registrada.</p>}
            {pages > 1 && <nav aria-label="Paginação de entradas" className={styles['income-history__pagination']}>
                {page > 1 && <Link href={href(page - 1)}>Anterior</Link>}
                {Array.from({ length: Math.min(5, pages) }, (_, index) => first + index).map(number => <Link key={number} href={href(number)} aria-current={number === page ? 'page' : undefined}>{number}</Link>)}
                {page < pages && <Link href={href(page + 1)}>Próxima</Link>}
            </nav>}
        </section>
    );
}
