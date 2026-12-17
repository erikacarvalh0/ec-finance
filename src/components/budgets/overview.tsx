'use client';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { useState } from 'react';
import { Button, Card, Input } from '@/components/ecds-v1/compat';
import { BudgetLimitDialog, BulkBudgetDialog, NewCategoryDialog, type BudgetRow } from './budget-dialogs';
import { CopyPreviousMonthBudgets } from './copy-previous';
import { useLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import styles from './overview.module.css';
import kit from '@/components/form-kit/fields.module.css';
import { FilterBar, FormField } from '@/components/form-field';
import { formatMonth } from '@/lib/format';
import { MonthField } from '@/components/form-field/month-field';
import { FormFeedback } from '@/components/FormFeedback';
import { formatCurrency } from '@/lib/money';
import { PageHeader } from '@/components/page-header';
import { DevelopmentNotice } from '@/components/notice';
import { TableFooter, usePaging } from '@/components/table-footer';
import { CategoryBadge } from '@/components/category-badge';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { RowActions } from '@/components/row-actions';
import { StatusBadge, type StatusBadgeTone } from '@/components/status-badge';

const money = (n: bigint | string) => formatCurrency(BigInt(n));
const pct = (s: bigint, l: bigint) => Number((s * BigInt(10000)) / l) / 100;
const percent = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';

/** The "Situação" tag: gray without a limit, then green, yellow from 80% on and pink once exceeded. */
function situation(spent: bigint, limit: bigint | null): { label: string; tone?: StatusBadgeTone } {
    if (limit === null) return { label: 'Sem orçamento' };
    if (spent > limit) return { label: 'Excedido', tone: 'exceeded' };
    if (spent === limit) return { label: 'Limite atingido', tone: 'pending' };
    return spent * BigInt(100) >= limit * BigInt(80)
        ? { label: 'Atenção', tone: 'pending' }
        : { label: 'Dentro do limite', tone: 'paid' };
}

export function BudgetOverview({ period, rows: serverRows }: { period: string; rows: BudgetRow[] }) {
    // Includes categories just created in the dialog, before the page re-renders (see live-list).
    const rows = useLiveItems(LIVE_LISTS.budgetCategories, serverRows);
    const [search, setSearch] = useState(''),
        [dialog, setDialog] = useState<BudgetRow | 'category' | 'all' | null>(null),
        [message, setMessage] = useState(''),
        [error, setError] = useState('');
    const total = rows.reduce((n, r) => n + BigInt(r.spent), BigInt(0)),
        defined = rows.filter((r) => r.limit !== null),
        limit = defined.reduce((n, r) => n + BigInt(r.limit!), BigInt(0)),
        covered = defined.reduce((n, r) => n + BigInt(r.spent), BigInt(0));
    const filtered = rows.filter((r) => r.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
    const paging = usePaging(filtered);
    const open = (next: typeof dialog) => {
        setMessage('');
        setError('');
        setDialog(next);
    };
    const close = () => setDialog(null);
    return (
        <div className={`finance-page ${styles.page}`}>
            <DevelopmentNotice area="Orçamentos" />
            <PageHeader
                title="Orçamentos"
                description="Acompanhe os gastos e configure os limites mensais por categoria."
                actions={
                    <>
                        <CopyPreviousMonthBudgets
                            targetPeriod={period}
                            categoryCount={rows.length}
                            onSuccess={setMessage}
                            onError={setError}
                        />
                        <Button onClick={() => open('all')}>Definir orçamento</Button>
                    </>
                }
            />
            <FilterBar action="/budgets" summary={[formatMonth(period)]}>
                <MonthField label="Mês de referência" name="period" defaultValue={period} required />
            </FilterBar>
            <FormFeedback message={message} />
            <p className={kit.feedback} role="alert">
                {error}
            </p>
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
                                paging.reset();
                            }}
                        />
                    </FormField>
                </div>
                {filtered.length > 0 ? (
                    <DataTable label="Orçamento por categoria" cards>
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
                            {paging.visible.map((r) => {
                                const s = BigInt(r.spent),
                                    l = r.limit === null ? null : BigInt(r.limit),
                                    p = l === null ? null : pct(s, l),
                                    status = situation(s, l);
                                return (
                                    <tr key={r.id}>
                                        <td data-card="title">
                                            <CategoryBadge name={r.name} color={r.color} />
                                        </td>
                                        <td data-card="amount" data-label="Gasto" data-align="end">
                                            {money(s)}
                                        </td>
                                        <td data-card="start" data-label="Limite" data-align="end">
                                            {l === null ? 'Não definido' : money(l)}
                                        </td>
                                        <td data-card="wide" data-label="Execução">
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
                                        <td data-card="status">
                                            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                                        </td>
                                        <td data-card="actions" data-align="end">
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
                <TableFooter label="Paginação das categorias" noun="categorias" {...paging.footer} />
            </Card>
            {dialog === 'category' && <NewCategoryDialog onClose={close} onSaved={setMessage} />}
            {dialog === 'all' && <BulkBudgetDialog rows={rows} period={period} onClose={close} onSaved={setMessage} />}
            {dialog && typeof dialog === 'object' && (
                <BudgetLimitDialog row={dialog} period={period} onClose={close} onSaved={setMessage} />
            )}
        </div>
    );
}
