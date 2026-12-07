import { notFound } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { getInvoicePaymentSummary } from '@/modules/cards/payment-service';
import { InvoicePaymentForm } from '@/components/cards/invoice-payment-form';
import { InvoicePaymentList } from '@/components/cards/invoice-payment-list';
import { invoicePaymentItem } from '@/components/cards/invoice-payment-item';
import { summarizeInvoiceAdjustments } from '@/modules/cards/adjustments';
import { formatCurrency } from '@/lib/money';
import { requirePageUser } from '@/lib/auth/require-user';
import { formatDate, formatMonth } from '@/lib/format';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { MarkFixedButton } from '@/components/finance/forms';
import { InvoiceImport } from '@/components/cards/invoice-import';
import { EmptyState } from '@/components/empty-state';
import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';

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
    const date = new Date(period + '-01T00:00:00Z');
    const closing = new Date(
        Date.UTC(
            date.getUTCFullYear(),
            date.getUTCMonth(),
            Math.min(
                invoice.closingDay,
                new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(),
            ),
        ),
    );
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
                <h2>Composição da fatura</h2>
                <p>Compras e parcelas: {formatCurrency(adjustments.chargesInCents)}</p>
                <p>Créditos e estornos importados: {formatCurrency(adjustments.creditsInCents)}</p>
                {adjustments.creditCount > 0 && (
                    <p>{adjustments.creditCount} lançamento(s) de crédito identificado(s) pelo valor negativo.</p>
                )}
                <p>Fechamento: {formatDate(closing)}</p>
                <p>Vencimento: {formatDate(invoice.dueDate)}</p>
                <p>
                    Essa é uma visão calculada. Não significa que o banco confirmou o fechamento ou o pagamento da
                    fatura.
                </p>
            </Card>
            <Card padding="lg">
                <h2>Pagamentos registrados manualmente</h2>
                {summary.balanceInCents > BigInt(0) && (
                    <InvoicePaymentForm
                        cardId={id}
                        period={period}
                        remainingInCents={summary.balanceInCents.toString()}
                    />
                )}
                <InvoicePaymentList
                    cardId={id}
                    period={period}
                    payments={payments.map((payment) =>
                        invoicePaymentItem({
                            id: payment.id,
                            paidAt: payment.paidAt.toISOString().slice(0, 10),
                            amountInCents: payment.amountInCents.toString(),
                        }),
                    )}
                />
                <p>Esses pagamentos são declarações manuais, não confirmações bancárias.</p>
            </Card>
            <Card padding="lg">
                <h2>Compras e parcelas</h2>
                {invoice.lines.length === 0 && <EmptyState message="Nenhum lançamento neste ciclo." />}
                <DataTable label="Compras e parcelas da fatura">
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Descrição</th>
                            <th>Categoria</th>
                            <th>Parcela</th>
                            <th data-align="end">Valor</th>
                            <th>Origem</th>
                            <th>Despesa fixa</th>
                        </tr>
                    </thead>
                    <tbody>
                        {invoice.lines.map((line) => (
                            <tr key={line.id}>
                                <td>{formatDate(line.date)}</td>
                                <td>{line.description}</td>
                                <td>{line.category ?? 'Não informada'}</td>
                                <td>{line.installmentLabel ?? '—'}</td>
                                <td data-align="end">{formatCurrency(line.amountInCents)}</td>
                                <td>{line.source === 'MANUAL' ? 'Manual' : 'Transação do cartão'}</td>
                                <td>
                                    {line.source === 'MANUAL' ? (
                                        '—'
                                    ) : line.isFixed ? (
                                        'Sim'
                                    ) : (
                                        <MarkFixedButton transactionId={line.id} description={line.description} />
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </DataTable>
            </Card>
        </div>
    );
}
