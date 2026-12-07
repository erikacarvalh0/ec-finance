import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getInvoicePaymentSummary } from '@/modules/cards/payment-service';
import { getCardLimitOverview } from '@/modules/cards/limits';
import { CardsManager } from '@/components/cards/cards-manager';
import styles from './page.module.css';
import { formatCurrency } from '@/lib/money';
import { currentMonth } from '@/lib/local-date';
import { requirePageUser } from '@/lib/auth/require-user';
import { formatDate, formatMonth } from '@/lib/format';

export const dynamic = 'force-dynamic';
const label = (period: string) => formatMonth(period);
export default async function CardsPage({
    searchParams,
}: {
    searchParams: Promise<{ month?: string; cardId?: string | string[]; invoicePage?: string }>;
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
        select: { id: true, name: true, closingDay: true, dueDay: true, creditLimitInCents: true, archivedAt: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const estimates = await Promise.all(
        cards.map((c) => (c.creditLimitInCents === null ? null : getCardLimitOverview(prisma, userId, c.id))),
    );
    const ids = Array.isArray(query.cardId) ? query.cardId : query.cardId ? [query.cardId] : [];
    const selected = cards.filter((c) => !ids.length || ids.includes(c.id));
    const rows: {
        id: string;
        name: string;
        total: bigint | null;
        balance: bigint | null;
        due: string | null;
        status: string;
    }[] = [];
    // Bound concurrent queries while retaining totals across the complete filtered set.
    for (let offset = 0; offset < selected.length; offset += 8) {
        const batch = await Promise.all(
            selected.slice(offset, offset + 8).map(async (c) => {
                if (!c.closingDay || !c.dueDay)
                    return { id: c.id, name: c.name, total: null, balance: null, due: null, status: 'Não disponível' };
                const { invoice, payments, summary } = await getInvoicePaymentSummary(prisma, userId, c.id, month);
                if (!invoice.lines.length && !payments.length) return null;
                return {
                    id: c.id,
                    name: c.name,
                    total: invoice.totalInCents,
                    balance: payments.length ? summary.balanceInCents : null,
                    due: formatDate(invoice.dueDate),
                    status: payments.length
                        ? { OPEN: 'Aberta', CLOSED: 'Fechada', PARTIALLY_PAID: 'Parcialmente paga', PAID: 'Quitada' }[
                              summary.status
                          ]
                        : 'Não disponível',
                };
            }),
        );
        for (const row of batch) if (row) rows.push(row);
    }
    const known = rows.filter((r) => r.total !== null),
        paid = rows.filter((r) => r.balance !== null);
    const total = known.reduce((n, r) => n + (r.total ?? BigInt(0)), BigInt(0)),
        open = paid.reduce((n, r) => n + (r.balance ?? BigInt(0)), BigInt(0));
    const pages = Math.max(1, Math.ceil(rows.length / 10)),
        page = Math.min(pages, Math.max(1, Math.trunc(Number(query.invoicePage) || 1)));
    const href = (p: number) => {
        const q = new URLSearchParams({ month, invoicePage: String(p) });
        ids.forEach((id) => q.append('cardId', id));
        return '/cards?' + q;
    };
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
                            value={paid.length ? formatCurrency(open) : 'Não disponível'}
                            icon="expense"
                            detail={paid.length + ' de ' + rows.length + ' faturas com pagamentos registrados'}
                        />
                        <IndicatorCard
                            title="Cartões no período"
                            value={known.length}
                            icon="card"
                            detail="Com faturas calculadas"
                        />
                    </IndicatorGrid>
                </CardsManager>
                <section className={styles.card}>
                    <h2>Faturas · {label(month)}</h2>
                    {!rows.length ? (
                        <p>Nenhuma fatura com lançamentos neste recorte.</p>
                    ) : (
                        <div className={styles.scroll}>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Cartão</th>
                                        <th>Competência</th>
                                        <th>Vencimento</th>
                                        <th>Total</th>
                                        <th>Status</th>
                                        <th>Ações</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.slice((page - 1) * 10, page * 10).map((row) => (
                                        <tr key={row.id}>
                                            <td>{row.name}</td>
                                            <td>{label(month)}</td>
                                            <td>{row.due ?? 'Não disponível'}</td>
                                            <td className={styles.amount}>
                                                {row.total === null ? 'A consultar' : formatCurrency(row.total)}
                                            </td>
                                            <td>{row.status}</td>
                                            <td>
                                                <Link href={`/cards/${row.id}/invoices/${month}`}>Ver fatura</Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {pages > 1 && (
                        <nav className={styles.pagination} aria-label="Paginação das faturas">
                            {page > 1 && <Link href={href(page - 1)}>Anterior</Link>}
                            <span>
                                {page} de {pages}
                            </span>
                            {page < pages && <Link href={href(page + 1)}>Próxima</Link>}
                        </nav>
                    )}
                </section>
                <section className={styles.card}>
                    <h2>Compras e parcelas</h2>
                    <p>Selecione uma fatura para consultar os lançamentos.</p>
                </section>
            </div>
        </>
    );
}
