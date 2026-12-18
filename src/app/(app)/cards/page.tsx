import type { Metadata } from 'next';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { Card } from '@/components/ecds-v1/compat';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getInvoicePaymentSummary } from '@/modules/cards/payment-service';
import { getCardLimitOverview } from '@/modules/cards/limits';
import { CardSpending } from '@/components/cards/card-spending';
import { CardsManager } from '@/components/cards/cards-manager';
import styles from './page.module.css';
import { formatCurrency } from '@/lib/money';
import { currentMonth } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { formatDate, formatMonth } from '@/lib/format';
import { PagedTable } from '@/components/table-footer/paged-table';
import { EmptyState } from '@/components/empty-state';
import { PaymentNotices } from '@/components/cards/payment-notices';
import { NewCardExpense } from '@/components/cards/new-card-expense';
import { listCategories } from '@/modules/categories/service';

export const metadata: Metadata = { title: 'Cartões e faturas | Finance' };

export const dynamic = 'force-dynamic';
const label = (period: string) => formatMonth(period);
export default async function CardsPage({
    searchParams,
}: {
    searchParams: Promise<{ month?: string; cardId?: string | string[] }>;
}) {
    const user = await requirePageUser();
    const userId = user.id,
        query = await searchParams;
    const month =
        typeof query.month === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(query.month)
            ? query.month
            : currentMonth();
    const cards = await prisma.creditCard.findMany({
        where: { userId },
        select: {
            id: true,
            name: true,
            closingDay: true,
            dueDay: true,
            paymentMonth: true,
            creditLimitInCents: true,
            archivedAt: true,
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const estimates = await Promise.all(
        cards.map((c) => (c.creditLimitInCents === null ? null : getCardLimitOverview(prisma, userId, c.id))),
    );
    const ids = Array.isArray(query.cardId) ? query.cardId : query.cardId ? [query.cardId] : [];
    const selected = cards.filter((c) => !ids.length || ids.includes(c.id));
    // Filtered to some cards: the invoices title names them and offers the way back to all.
    const filtered = ids.length > 0 && selected.length > 0;
    const categories = await listCategories(prisma, userId);
    const rows: {
        id: string;
        name: string;
        total: bigint | null;
        balance: bigint | null;
        due: string | null;
        status: string;
        /** Purchases, installments and credits on the invoice. */
        count: number;
    }[] = [];
    // Bound concurrent queries while retaining totals across the complete filtered set.
    for (let offset = 0; offset < selected.length; offset += 8) {
        const batch = await Promise.all(
            selected.slice(offset, offset + 8).map(async (c) => {
                if (!c.closingDay || !c.dueDay)
                    return {
                        id: c.id,
                        name: c.name,
                        total: null,
                        balance: null,
                        due: null,
                        status: 'Não disponível',
                        count: 0,
                    };
                const { invoice, payments, summary } = await getInvoicePaymentSummary(prisma, userId, c.id, month);
                if (!invoice.lines.length && !payments.length) return null;
                return {
                    id: c.id,
                    name: c.name,
                    total: invoice.totalInCents,
                    count: invoice.lines.length,
                    balance: summary.balanceInCents,
                    due: formatDate(invoice.dueDate),
                    status: { OPEN: 'Aberta', CLOSED: 'Fechada', PARTIALLY_PAID: 'Parcialmente paga', PAID: 'Quitada' }[
                        summary.status
                    ],
                };
            }),
        );
        for (const row of batch) if (row) rows.push(row);
    }
    // A card without closing/due days has no computed invoice; the totals cover the others.
    const known = rows.filter((r) => r.total !== null);
    const total = known.reduce((n, r) => n + (r.total ?? BigInt(0)), BigInt(0)),
        open = known.reduce((n, r) => n + (r.balance ?? BigInt(0)), BigInt(0));
    return (
        <>
            <div className={`finance-page ${styles.page}`}>
                <CardsManager
                    cards={cards.map((c, i) => ({
                        ...c,
                        creditLimitInCents: c.creditLimitInCents?.toString() ?? null,
                        archivedAt: c.archivedAt?.toISOString() ?? null,
                        estimate: estimates[i]
                            ? {
                                  used: estimates[i]!.estimatedUsedInCents.toString(),
                                  available: estimates[i]!.estimatedAvailableInCents.toString(),
                              }
                            : null,
                    }))}
                    month={month}
                    selected={ids}
                    aside={
                        <CardSpending
                            month={month}
                            rows={rows.flatMap(({ id, name, total, count }) =>
                                total === null || !count ? [] : [{ id, name, total, count }],
                            )}
                        />
                    }
                >
                    <IndicatorGrid label="Indicadores de cartões">
                        <IndicatorCard
                            title={known.length < rows.length ? 'Total parcial das faturas' : 'Total das faturas'}
                            value={known.length ? formatCurrency(total) : 'Não disponível'}
                            icon="card"
                            detail={known.length + ' de ' + rows.length + ' faturas com valor'}
                        />
                        <IndicatorCard
                            title="Valor em aberto"
                            value={known.length ? formatCurrency(open) : 'Não disponível'}
                            icon="expense"
                            detail="Total das faturas menos os pagamentos registrados"
                        />
                        <IndicatorCard
                            title="Cartões no período"
                            value={known.length}
                            icon="card"
                            detail="Com faturas calculadas"
                        />
                    </IndicatorGrid>
                </CardsManager>
                <PaymentNotices userId={userId} period={month} cardIds={selected.map((c) => c.id)} />
                <Card padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2 className={styles.title}>
                            Faturas · {label(month)}
                            {filtered ? ' · ' + selected.map((c) => c.name).join(', ') : ''}
                        </h2>
                        {filtered && (
                            <Link className={styles.rowLink} href={'/cards?' + new URLSearchParams({ month })}>
                                Mostrar todos
                            </Link>
                        )}
                    </header>
                    {!rows.length ? (
                        <EmptyState
                            message="Nenhuma fatura com lançamentos neste recorte."
                            hint="Registre uma despesa no crédito para ela entrar na fatura do cartão."
                            action={
                                <NewCardExpense
                                    cards={cards
                                        .filter((c) => !c.archivedAt)
                                        .map((c) => ({ id: c.id, name: c.name, closingDay: c.closingDay }))}
                                    categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                                    cardId={selected.length === 1 ? selected[0].id : undefined}
                                    month={month}
                                />
                            }
                        />
                    ) : (
                        <PagedTable
                            key={month + ids.join()}
                            label="Faturas"
                            cards
                            noun="faturas"
                            head={
                                <thead>
                                    <tr>
                                        <th scope="col">Cartão</th>
                                        <th scope="col">Mês de referência</th>
                                        <th scope="col">Vencimento</th>
                                        <th scope="col" data-align="end">
                                            Total
                                        </th>
                                        <th scope="col" data-align="end">
                                            Em aberto
                                        </th>
                                        <th scope="col">Status</th>
                                        <th scope="col">Ações</th>
                                    </tr>
                                </thead>
                            }
                            rows={rows.map((row) => ({
                                id: row.id,
                                node: (
                                    <tr key={row.id}>
                                        <td data-card="title">{row.name}</td>
                                        <td data-card="hidden">{label(month)}</td>
                                        <td data-card="start" data-label="Vencimento">
                                            {row.due ?? 'Não disponível'}
                                        </td>
                                        <td data-card="amount" data-label="Total" data-align="end">
                                            {row.total === null ? 'A consultar' : formatCurrency(row.total)}
                                        </td>
                                        <td data-card="end" data-label="Em aberto" data-align="end">
                                            {row.balance === null ? '—' : formatCurrency(row.balance)}
                                        </td>
                                        <td data-card="status">{row.status}</td>
                                        <td data-card="link">
                                            <Link
                                                className={styles.rowLink}
                                                href={`/cards/${row.id}/invoices/${month}`}
                                                aria-label={`Ver fatura de ${row.name}`}
                                            >
                                                Ver fatura
                                            </Link>
                                        </td>
                                    </tr>
                                ),
                            }))}
                        />
                    )}
                </Card>
            </div>
        </>
    );
}
