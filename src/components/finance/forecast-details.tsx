'use client';

import { useState, useRef } from 'react';
import { OccurrenceControl } from './occurrence-control';
import styles from './forecast-details.module.css';
import { formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { EmptyState } from '@/components/empty-state';

type Item = {
    /** Unique within the month. */
    key: string;
    sourceId: string;
    /** Card purchases are paid through their invoice, not one by one. */
    invoice?: { href: string; paid: boolean } | null;
    /** Imported from a card invoice. */
    imported?: boolean;
    description: string;
    planned: string;
    status: 'PENDING' | 'SETTLED' | 'CANCELED';
    overdue: boolean;
};
type Month = {
    period: string;
    expense: string;
    income: string;
    balance: string;
    paid: string;
    pendingExpense: string;
    received: string;
    pendingIncome: string;
    expenses: Item[];
    incomes: Item[];
};
const format = (value: string) => formatCurrency(Number(value));
const label = (period: string) => formatMonth(period);

export function ForecastDetails({ months, initialPeriod }: { months: Month[]; initialPeriod: string }) {
    const [selected, setSelected] = useState(initialPeriod);
    const dirty = useRef(new Set<string>());
    const tabs = useRef<Array<HTMLButtonElement | null>>([]);
    const month = months.find((item) => item.period === selected) ?? months[0];
    if (!month) return null;
    function select(period: string) {
        if (period === month.period) return true;
        if (dirty.current.size && !window.confirm('Descartar alterações não salvas?')) return false;
        dirty.current.clear();
        setSelected(period);
        return true;
    }
    return (
        <details className={styles['forecast-details']}>
            <summary>Detalhamento dos lançamentos e conciliação</summary>
            <div className={styles['forecast-details__tabs']} role="tablist" aria-label="Meses do planejamento">
                {months.map((item, index) => (
                    <button
                        key={item.period}
                        ref={(element) => {
                            tabs.current[index] = element;
                        }}
                        type="button"
                        role="tab"
                        id={'forecast-tab-' + item.period}
                        aria-selected={month.period === item.period}
                        aria-controls="forecast-month-panel"
                        tabIndex={month.period === item.period ? 0 : -1}
                        onClick={() => select(item.period)}
                        onKeyDown={(event) => {
                            const next =
                                event.key === 'ArrowRight'
                                    ? (index + 1) % months.length
                                    : event.key === 'ArrowLeft'
                                      ? (index + months.length - 1) % months.length
                                      : event.key === 'Home'
                                        ? 0
                                        : event.key === 'End'
                                          ? months.length - 1
                                          : -1;
                            if (next >= 0) {
                                event.preventDefault();
                                if (select(months[next].period)) tabs.current[next]?.focus();
                            }
                        }}
                    >
                        <span>{label(item.period)}</span>
                        <strong>{format(item.balance)}</strong>
                        <small>Saldo projetado</small>
                    </button>
                ))}
            </div>
            <div
                key={month.period}
                id="forecast-month-panel"
                role="tabpanel"
                aria-labelledby={'forecast-tab-' + month.period}
                className={styles['forecast-details__panel']}
            >
                <h2>{label(month.period)}</h2>
                <p>
                    {month.expenses.length} despesas · {month.incomes.length} entradas
                </p>
                <div className={styles['forecast-details__summary']}>
                    <article>
                        <span>Saídas previstas</span>
                        <strong>{format(month.expense)}</strong>
                        <small>Pagamentos realizados: {format(month.paid)}</small>
                        <small>Pendentes: {format(month.pendingExpense)}</small>
                    </article>
                    <article>
                        <span>Entradas previstas</span>
                        <strong>{format(month.income)}</strong>
                        <small>Recebimentos realizados: {format(month.received)}</small>
                        <small>Pendentes: {format(month.pendingIncome)}</small>
                    </article>
                    <article>
                        <span>Saldo projetado</span>
                        <strong>{format(month.balance)}</strong>
                    </article>
                </div>
                {(['expense', 'income'] as const).map((kind) => {
                    const items = kind === 'expense' ? month.expenses : month.incomes;
                    const title = kind === 'expense' ? 'Despesas' : 'Entradas';
                    return (
                        <section key={kind}>
                            <h3>{title}</h3>
                            {items.length === 0 ? (
                                <EmptyState
                                    compact
                                    message={
                                        kind === 'expense' ? 'Nenhuma despesa prevista.' : 'Nenhuma entrada prevista.'
                                    }
                                />
                            ) : (
                                <div
                                    className={styles['forecast-details__scroll']}
                                    role="region"
                                    aria-label={title}
                                    tabIndex={0}
                                >
                                    <table aria-label={title}>
                                        <thead>
                                            <tr>
                                                <th scope="col">Descrição</th>
                                                <th scope="col">Previsto</th>
                                                <th scope="col">Conciliação: status, valor real e ação</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((item) => (
                                                <tr key={item.key}>
                                                    <th scope="row">
                                                        {item.description}
                                                        {item.imported && (
                                                            <small className={styles['forecast-details__imported']}>
                                                                Importada
                                                            </small>
                                                        )}
                                                        {item.overdue && (
                                                            <small className={styles['forecast-details__overdue']}>
                                                                Atrasada
                                                            </small>
                                                        )}
                                                    </th>
                                                    <td>{format(item.planned)}</td>
                                                    <td>
                                                        {item.invoice ? (
                                                            <a href={item.invoice.href}>
                                                                {item.invoice.paid ? 'Paga na fatura' : 'Na fatura'}
                                                            </a>
                                                        ) : (
                                                            <OccurrenceControl
                                                                kind={kind}
                                                                sourceId={item.sourceId}
                                                                month={month.period}
                                                                initialStatus={item.status}
                                                                description={item.description}
                                                                onDirty={(value) => {
                                                                    const key = kind + ':' + item.sourceId;
                                                                    if (value) dirty.current.add(key);
                                                                    else dirty.current.delete(key);
                                                                }}
                                                            />
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>
        </details>
    );
}
