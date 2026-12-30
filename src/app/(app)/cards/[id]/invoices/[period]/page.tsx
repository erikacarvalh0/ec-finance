import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { getInvoicePaymentSummary } from '@/modules/cards/payment-service';
import { InvoicePayments } from '@/components/cards/invoice-payments';
import { InvoiceLineActions } from '@/components/cards/invoice-line-actions';
import { invoicePaymentItem } from '@/components/cards/invoice-payment-item';
import { summarizeInvoiceAdjustments } from '@/modules/cards/adjustments';
import { formatCurrency } from '@/lib/money';
import { requirePageUser } from '@/lib/auth/require-user';
import { formatDate, formatMonth } from '@/lib/format';
import { PageHeader } from '@/components/page-header';
import { InvoiceLineCategory } from '@/components/cards/invoice-line-category';
import { listCategories } from '@/modules/categories/service';
import { PagedTable } from '@/components/table-footer/paged-table';
import { InvoiceImport } from '@/components/cards/invoice-import';
import { PaymentNotices } from '@/components/cards/payment-notices';
import { Notice } from '@/components/notice';
import { EmptyState } from '@/components/empty-state';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import styles from './page.module.css';
import { isPeriod, periodStart } from '@/lib/period';
import { getInvoiceClosingDate } from '@/modules/cards/invoice';

export async function generateMetadata({ params }: { params: Promise<{ period: string }> }): Promise<Metadata> {
    const { period } = await params;
    const valid = isPeriod(period);
    return { title: `${valid ? `Fatura de ${formatMonth(period)}` : 'Fatura'} | Finance` };
}

export const dynamic = 'force-dynamic';

export default async function InvoicePage({ params }: { params: Promise<{ id: string; period: string }> }) {
    const user = await requirePageUser();

    const { id, period } = await params;
    let record: Awaited<ReturnType<typeof getInvoicePaymentSummary>>;

    try {
        record = await getInvoicePaymentSummary(prisma, user.id, id, period);
    } catch (error) {
        if (error instanceof NotFoundError) {
            notFound();
        }

        if (error instanceof ValidationError) {
            return (
                <div className="finance-page">
                    <PageHeader
                        back={{ href: '/cards', label: 'Voltar aos cartões' }}
                        title="Fatura indisponível"
                        description="Confira as datas de fechamento e vencimento deste cartão."
                    />
                </div>
            );
        }

        throw error;
    }

    const { invoice, payments, summary } = record;
    const card = await prisma.creditCard.findFirst({ where: { id, userId: user.id }, select: { name: true } });
    if (!card) notFound();
    const categories = await listCategories(prisma, user.id);
    const date = periodStart(period);
    const closing = getInvoiceClosingDate(period, invoice.closingDay);
    const adjustments = summarizeInvoiceAdjustments(invoice.lines);
    const statusLabels = {
        OPEN: 'Aberta',
        CLOSED: 'Fechada',
        PARTIALLY_PAID: 'Parcialmente paga',
        PAID: 'Quitada',
    };

    return (
        <div className="finance-page">
            <PageHeader
                back={{ href: '/cards', label: 'Voltar aos cartões' }}
                title={`${card.name} · ${formatMonth(date)}`}
                actions={<InvoiceImport cardId={id} period={period} closingDay={invoice.closingDay} />}
            />
            <PaymentNotices userId={user.id} period={period} cardIds={[id]} />
            {summary.overpaidInCents > BigInt(0) && (
                <Notice>
                    Os pagamentos registrados passam do total desta fatura em {formatCurrency(summary.overpaidInCents)}.
                    Pode faltar uma compra, ou um pagamento estar a mais.
                </Notice>
            )}
            <IndicatorGrid label="Resumo da fatura">
                <IndicatorCard
                    title="Total previsto e registrado"
                    icon="card"
                    value={formatCurrency(invoice.totalInCents)}
                    detail={`Vencimento em ${formatDate(invoice.dueDate)}`}
                    highlighted
                />
                <IndicatorCard title="Total pago" icon="deposit" value={formatCurrency(summary.paidInCents)} />
                <IndicatorCard
                    title="Saldo devedor"
                    icon="balance"
                    value={formatCurrency(summary.balanceInCents)}
                    detail={`Status: ${statusLabels[summary.status]}`}
                />
            </IndicatorGrid>
            <Card padding="lg">
                <h2 className={styles.title}>Composição da fatura</h2>
                <dl className={styles.facts}>
                    <div>
                        <dt>Compras e parcelas</dt>
                        <dd>{formatCurrency(adjustments.chargesInCents)}</dd>
                    </div>
                    <div>
                        <dt>Créditos e estornos importados</dt>
                        <dd>{formatCurrency(adjustments.creditsInCents)}</dd>
                    </div>
                    <div>
                        <dt>Fechamento</dt>
                        <dd>{formatDate(closing)}</dd>
                    </div>
                    <div>
                        <dt>Vencimento</dt>
                        <dd>{formatDate(invoice.dueDate)}</dd>
                    </div>
                </dl>
                {adjustments.creditCount > 0 && (
                    <p className={styles.note}>
                        {adjustments.creditCount} lançamento(s) de crédito identificado(s) pelo valor negativo.
                    </p>
                )}
                <p className={styles.note}>
                    Essa é uma visão calculada. Não significa que o banco confirmou o fechamento ou o pagamento da
                    fatura.
                </p>
            </Card>
            <Card padding="lg">
                <InvoicePayments
                    cardId={id}
                    period={period}
                    balanceInCents={summary.balanceInCents.toString()}
                    payments={payments.map((payment) =>
                        invoicePaymentItem({
                            id: payment.id,
                            paidAt: payment.paidAt.toISOString().slice(0, 10),
                            amountInCents: payment.amountInCents.toString(),
                        }),
                    )}
                />
            </Card>
            <Card padding="lg">
                <h2 className={styles.title}>Compras e parcelas</h2>
                {invoice.lines.length === 0 && <EmptyState message="Nenhum lançamento neste ciclo." />}
                <PagedTable
                    label="Compras e parcelas da fatura"
                    cards
                    noun="lançamentos"
                    initialSize={25}
                    head={
                        <thead>
                            <tr>
                                <th scope="col">Data</th>
                                <th scope="col">Descrição</th>
                                <th scope="col">Categoria</th>
                                <th scope="col">Parcela</th>
                                <th scope="col" data-align="end">
                                    Valor
                                </th>
                                <th scope="col">Origem</th>
                                <th scope="col">Fixa</th>
                                <th scope="col">Ações</th>
                            </tr>
                        </thead>
                    }
                    rows={invoice.lines.map((line) => ({
                        id: line.id,
                        node: (
                            <tr key={line.id}>
                                <td data-card="start" data-label="Data">
                                    {formatDate(line.date)}
                                </td>
                                <td data-card="title">{line.description}</td>
                                <td data-card="tags">
                                    <InvoiceLineCategory
                                        expenseId={line.expenseId}
                                        from={{ month: period, chargeMonth: line.chargeMonth }}
                                        of={line.description}
                                        name={line.category ?? 'Sem categoria'}
                                        color={line.categoryColor}
                                        categories={categories}
                                    />
                                </td>
                                <td data-card="end" data-label="Parcela">
                                    {line.installmentLabel ?? '—'}
                                </td>
                                <td data-card="amount" data-align="end">
                                    {formatCurrency(line.amountInCents)}
                                </td>
                                <td data-card="start" data-label="Origem">
                                    {line.source === 'MANUAL' ? 'Manual' : 'Importada'}
                                </td>
                                <td data-card="end" data-label="Fixa">
                                    {line.fixed ? 'Sim' : 'Não'}
                                </td>
                                <td data-card={line.source === 'IMPORTED' ? 'actions' : 'hidden'}>
                                    {line.source === 'IMPORTED' ? (
                                        <InvoiceLineActions
                                            expenseId={line.expenseId}
                                            description={line.description}
                                            fixed={line.fixed}
                                        />
                                    ) : (
                                        '—'
                                    )}
                                </td>
                            </tr>
                        ),
                    }))}
                />
            </Card>
        </div>
    );
}
