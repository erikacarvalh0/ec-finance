'use client';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { useState } from 'react';
import { Button, Card, Input, Select } from '@/components/ecds-v1/compat';
import { BudgetLimitDialog, BulkBudgetDialog, NewCategoryDialog, type BudgetRow } from './budget-dialogs';
import { CopyPreviousMonthBudgets } from './copy-previous';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import styles from './overview.module.css';
import { FilterBar, FormField } from '@/components/form-field';
import { MonthField } from '@/components/form-field/month-field';
import { FormFeedback } from '@/components/FormFeedback';
import { PAGE_SIZE_OPTIONS } from '@/components/finance/select-options';
import { formatCurrency } from '@/lib/money';
import { PageHeader } from '@/components/page-header';
import { DevelopmentNotice } from '@/components/notice';
import { Pagination } from '@/components/pagination';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { RowActions } from '@/components/row-actions';

const money = (n: bigint | string) => formatCurrency(BigInt(n));
const pct = (s: bigint, l: bigint) => Number((s * BigInt(10000)) / l) / 100;
const percent = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';

function situation(spent: bigint, limit: bigint | null) {
    if (limit === null) return 'Sem orçamento';
    if (spent > limit) return 'Limite excedido';
    if (spent === limit) return 'Limite atingido';
    return spent * BigInt(100) >= limit * BigInt(80) ? 'Atenção' : 'Dentro do limite';
}

export function BudgetOverview({ period, rows: serverRows }: { period: string; rows: BudgetRow[] }) {
    // Includes categories just created in the dialog, before the page re-renders (see live-list).
    const rows = useLiveItems(LIVE_LISTS.budgetCategories, serverRows);
    const [search, setSearch] = useState(''),
        [page, setPage] = useState(1),
        [size, setSize] = useState(10),
        [dialog, setDialog] = useState<BudgetRow | 'category' | 'all' | null>(null),
        [message, setMessage] = useState('');
    const total = rows.reduce((n, r) => n + BigInt(r.spent), BigInt(0)),
        defined = rows.filter((r) => r.limit !== null),
        limit = defined.reduce((n, r) => n + BigInt(r.limit!), BigInt(0)),
        covered = defined.reduce((n, r) => n + BigInt(r.spent), BigInt(0));
    const filtered = rows.filter((r) => r.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),
        pages = Math.max(1, Math.ceil(filtered.length / size)),
        current = Math.min(page, pages);
    const open = (next: typeof dialog) => {
        setMessage('');
        setDialog(next);
    };
    const close = () => setDialog(null);
    return (
        <div className={`finance-page ${styles.page}`}>
            <DevelopmentNotice area="Orçamentos" />
            <PageHeader
                title="Orçamentos"
                description="Acompanhe os gastos e configure os limites mensais por categoria."
                actions={<Button onClick={() => open('all')}>Definir orçamento</Button>}
            />
            <FilterBar action="/budgets">
                <MonthField label="Mês de referência" name="period" defaultValue={period} required />
            </FilterBar>
            <FormFeedback message={message} />
            <IndicatorGrid label="Indicadores de orçamento">
                <IndicatorCard
                    title="Gasto nas categorias"
                    value={money(total)}
                    icon="expense"
                    detail="Todas as categorias do mês"
                />
                <IndicatorCard
                    title="Limites definidos"
                    value={defined.length + ' de ' + rows.length}
                    icon="limit"
                    detail="Categorias com orçamento salvo"
                />
                <IndicatorCard
                    title="Execução do orçamento"
                    value={limit > BigInt(0) ? percent(pct(covered, limit)) : 'Não calculada'}
                    icon="percentage"
                    detail={defined.length + ' de ' + rows.length + ' categorias consideradas'}
                />
            </IndicatorGrid>
            <Card padding="lg">
                <header className={styles.sectionHeader}>
                    <h2>Orçamento por categoria</h2>
                    <Button variant="secondary" size="sm" onClick={() => open('category')}>
                        Nova categoria
                    </Button>
                </header>
                <div className={styles.toolbar}>
                    <FormField label="Buscar categoria">
                        <Input
                            type="search"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                        />
                    </FormField>
                    <Select
                        name="size"
                        label="Itens por página"
                        value={String(size)}
                        onValueChange={(value) => {
                            setSize(Number(value));
                            setPage(1);
                        }}
                        options={PAGE_SIZE_OPTIONS}
                    />
                </div>
                {filtered.length > 0 ? (
                    <DataTable label="Orçamento por categoria">
                        <thead>
                            <tr>
                                <th scope="col">Categoria</th>
                                <th scope="col" data-align="end">
                                    Gasto
                                </th>
                                <th scope="col" data-align="end">
                                    Limite
                                </th>
                                <th scope="col">Execução</th>
                                <th scope="col">Situação</th>
                                <th scope="col" data-align="end">
                                    Ações
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.slice((current - 1) * size, current * size).map((r) => {
                                const s = BigInt(r.spent),
                                    l = r.limit === null ? null : BigInt(r.limit),
                                    p = l === null ? null : pct(s, l);
                                return (
                                    <tr key={r.id}>
                                        <td>{r.name}</td>
                                        <td data-align="end">{money(s)}</td>
                                        <td data-align="end">{l === null ? 'Não definido' : money(l)}</td>
                                        <td>
                                            {p === null ? (
                                                '—'
                                            ) : (
                                                <span className={styles.execution}>
                                                    <progress
                                                        max={100}
                                                        value={Math.max(0, Math.min(100, p))}
                                                        aria-label={'Execução de ' + r.name}
                                                    />
                                                    <span>{percent(p)}</span>
                                                </span>
                                            )}
                                        </td>
                                        <td>{situation(s, l)}</td>
                                        <td data-align="end">
                                            <RowActions
                                                label={'Ações de ' + r.name}
                                                items={[
                                                    {
                                                        label: l === null ? 'Definir limite' : 'Editar limite',
                                                        onSelect: () => open(r),
                                                    },
                                                ]}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTable>
                ) : (
                    <EmptyState
                        message="Nenhuma categoria encontrada."
                        action={
                            <Button variant="secondary" size="sm" onClick={() => open('category')}>
                                Nova categoria
                            </Button>
                        }
                    />
                )}
                <Pagination label="Paginação das categorias" page={current} pages={pages} onPageChange={setPage} />
            </Card>
            <div className={styles.grid}>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Distribuição do gasto</h2>
                    </header>
                    {total > BigInt(0) ? (
                        <ul className={styles.distribution}>
                            {rows
                                .filter((r) => BigInt(r.spent) > BigInt(0))
                                .sort((a, b) => (BigInt(a.spent) > BigInt(b.spent) ? -1 : 1))
                                .map((r) => (
                                    <li key={r.id}>
                                        <span>{r.name}</span>
                                        <span>
                                            {money(r.spent)} · {percent(pct(BigInt(r.spent), total))}
                                        </span>
                                        <progress
                                            max={100}
                                            value={Math.min(100, pct(BigInt(r.spent), total))}
                                            aria-label={r.name}
                                        />
                                    </li>
                                ))}
                        </ul>
                    ) : (
                        <EmptyState compact message="Nenhum gasto registrado nas categorias." />
                    )}
                </Card>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Reutilizar orçamento</h2>
                    </header>
                    <p className={styles.text}>
                        Copie somente os limites ainda não definidos. Gastos e lançamentos não são copiados.
                    </p>
                    <CopyPreviousMonthBudgets targetPeriod={period} categoryCount={rows.length} />
                </Card>
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>Saldo acumulado</h2>
                    </header>
                    <p className={styles.text}>
                        Simulação: limite do mês mais a sobra positiva do mês anterior. Não altera limites ou alertas.
                    </p>
                    <dl className={styles.list}>
                        {rows.map((r) => (
                            <div key={r.id}>
                                <dt>{r.name}</dt>
                                <dd>{r.simulated === null ? '—' : money(r.simulated)}</dd>
                            </div>
                        ))}
                    </dl>
                </Card>
            </div>
            {dialog === 'category' && <NewCategoryDialog onClose={close} onSaved={setMessage} />}
            {dialog === 'all' && <BulkBudgetDialog rows={rows} period={period} onClose={close} onSaved={setMessage} />}
            {dialog && typeof dialog === 'object' && (
                <BudgetLimitDialog row={dialog} period={period} onClose={close} onSaved={setMessage} />
            )}
        </div>
    );
}
