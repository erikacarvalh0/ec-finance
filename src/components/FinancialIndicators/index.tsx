'use client';

import { useId, useRef, useState } from 'react';
import { Card } from '@erikacarvalho/design-system/Card';
import type { summarizeLedgerIndicators } from '@/modules/reports/financial-indicators';
import { ProgressBar } from '@/components/ProgressBar';
import styles from './index.module.css';
import { formatCurrency } from '@/lib/money';
import { formatNumber } from '@/lib/format';

type Data = ReturnType<typeof summarizeLedgerIndicators>;
const money = (cents: number) => formatCurrency(cents);
function percent(value: number, total: number, digits: number) {
    const ratio = total > 0 ? (value / total) * 100 : 0;
    const minimum = 10 ** -digits;
    const format = (n: number) => formatNumber(n, digits);
    return ratio > 0 && ratio < minimum ? '< ' + format(minimum) + '%' : format(ratio) + '%';
}
export function FinancialIndicators({ data }: { data: Data }) {
    const [active, setActive] = useState<'expense' | 'income'>('expense');
    const [expanded, setExpanded] = useState(false);
    const id = useId();
    const tabs = useRef<Array<HTMLButtonElement | null>>([]);
    const selected = data[active];
    const total = selected?.categories.reduce((sum, row) => sum + row.cents, 0) ?? 0;
    // The share of what was spent: a category with more refunds than purchases has none.
    const spent = selected?.categories.reduce((sum, row) => sum + Math.max(0, row.cents), 0) ?? 0;
    const label = active === 'expense' ? 'despesas' : 'entradas';
    const income = data.income?.total;
    const expense = data.expense?.total;
    const valid = income !== undefined && expense !== undefined;
    const scale = Math.max(income ?? 0, expense ?? 0);
    const difference = selected ? selected.total - total : 0;
    return (
        <section className={styles.module} aria-label="Indicadores financeiros">
            <div className={styles.grid}>
                <section aria-labelledby={id + '-flow'}>
                    <Card customClass={styles.card}>
                        <h2 id={id + '-flow'}>Fluxo de caixa do mês</h2>
                        <p>Entradas e despesas em uma mesma escala</p>
                        {valid ? (
                            <>
                                <div className={styles.balance}>
                                    <span>Saldo do mês</span>
                                    <strong>{money(income - expense)}</strong>
                                </div>
                                {[
                                    { label: 'Entradas', value: income, color: '#008B88' },
                                    { label: 'Despesas', value: expense, color: '#D9476A' },
                                ].map((row) => (
                                    <div className={styles.flowRow} key={row.label}>
                                        <ProgressBar
                                            label={row.label}
                                            detail={money(row.value)}
                                            value={row.value}
                                            total={scale}
                                            color={row.color}
                                        />
                                    </div>
                                ))}
                                <p className={styles.summary}>
                                    {scale === 0
                                        ? 'Nenhuma movimentação neste período'
                                        : income === 0
                                          ? 'Sem entradas no período para calcular a proporção'
                                          : expense < 0
                                            ? 'Os estornos superam as despesas neste período'
                                            : 'As despesas representam ' +
                                              percent(expense, income, 1) +
                                              ' das entradas.'}
                                </p>
                            </>
                        ) : (
                            <p>Não foi possível carregar os indicadores.</p>
                        )}
                    </Card>
                </section>
                <section aria-labelledby={id + '-categories'}>
                    <Card customClass={styles.card}>
                        <h2 id={id + '-categories'}>Distribuição por categoria</h2>
                        <p>Valores e participação no total categorizado</p>
                        <div role="tablist" aria-label="Tipo de categoria" className={styles.tabs}>
                            {(['expense', 'income'] as const).map((type, index) => (
                                <button
                                    key={type}
                                    ref={(node) => {
                                        tabs.current[index] = node;
                                    }}
                                    type="button"
                                    role="tab"
                                    id={id + '-' + type}
                                    aria-controls={id + '-panel'}
                                    aria-selected={active === type}
                                    tabIndex={active === type ? 0 : -1}
                                    onClick={() => {
                                        if (active !== type) {
                                            setActive(type);
                                            setExpanded(false);
                                        }
                                    }}
                                    onKeyDown={(event) => {
                                        const next =
                                            event.key === 'Home'
                                                ? 0
                                                : event.key === 'End'
                                                  ? 1
                                                  : ['ArrowLeft', 'ArrowRight'].includes(event.key)
                                                    ? 1 - index
                                                    : -1;
                                        if (next >= 0) {
                                            event.preventDefault();
                                            tabs.current[next]?.focus();
                                        }
                                    }}
                                >
                                    {type === 'expense' ? 'Despesas' : 'Entradas'}
                                </button>
                            ))}
                        </div>
                        <div
                            role="tabpanel"
                            id={id + '-panel'}
                            aria-labelledby={id + '-' + active}
                            className={styles.panel}
                        >
                            {selected ? (
                                <>
                                    <p>Total de {label} categorizadas</p>
                                    <strong className={styles.total}>{money(total)}</strong>
                                    <p>
                                        {selected.categories.length}{' '}
                                        {selected.categories.length === 1
                                            ? 'categoria registrada'
                                            : 'categorias registradas'}
                                    </p>
                                    {selected.categories.length === 0 ? (
                                        <p>
                                            Nenhuma {active === 'expense' ? 'despesa' : 'entrada'} categorizada neste
                                            período
                                        </p>
                                    ) : (
                                        <ul className={styles.list}>
                                            {selected.categories.slice(0, expanded ? undefined : 5).map((row) => {
                                                const color = /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : '#929CAA';
                                                return (
                                                    <li key={row.id}>
                                                        <ProgressBar
                                                            label={row.name}
                                                            detail={
                                                                money(row.cents) +
                                                                (row.cents < 0
                                                                    ? ' · estorno'
                                                                    : ' · ' +
                                                                      percent(
                                                                          row.cents,
                                                                          spent,
                                                                          active === 'expense' ? 2 : 1,
                                                                      ))
                                                            }
                                                            value={row.cents}
                                                            total={spent}
                                                            color={color}
                                                        />
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                    {selected.categories.length > 5 && (
                                        <button
                                            type="button"
                                            className={styles.expand}
                                            aria-expanded={expanded}
                                            onClick={() => setExpanded(!expanded)}
                                        >
                                            {expanded
                                                ? 'Mostrar menos'
                                                : 'Ver todas as ' + selected.categories.length + ' categorias'}
                                        </button>
                                    )}
                                    {difference !== 0 && (
                                        <aside className={styles.notice}>
                                            <strong>Valores a conferir</strong>
                                            <div>
                                                Categorias: {money(total)} · Fluxo: {money(selected.total)}
                                            </div>
                                            <div>Diferença de {money(Math.abs(difference))} entre os totais.</div>
                                        </aside>
                                    )}
                                </>
                            ) : (
                                <p>Não foi possível carregar as categorias.</p>
                            )}
                        </div>
                    </Card>
                </section>
            </div>
        </section>
    );
}
