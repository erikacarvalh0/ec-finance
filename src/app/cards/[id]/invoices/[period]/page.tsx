import Link from 'next/link';
import styles from '../../../page.module.css';
import { notFound, redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getInvoicePaymentSummary } from '@/modules/cards/payment-service';
import { InvoicePaymentForm } from '@/components/cards/invoice-payment-form';
import { summarizeInvoiceAdjustments } from '@/modules/cards/adjustments';

export const dynamic = 'force-dynamic';

const currency = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
});

function money(amount: bigint) {
    return currency.format(Number(amount) / 100);
}

export default async function InvoicePage({
    params,
}: {
    params: Promise<{ id: string; period: string }>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const { id, period } = await params;
    let record: Awaited<ReturnType<typeof getInvoicePaymentSummary>>;

    try {
        record = await getInvoicePaymentSummary(prisma, session.user.id, id, period);
    } catch (error) {
        if (error instanceof Error && error.message === 'Card not found') {
            notFound();
        }

        if (error instanceof Error && (
            error.message === 'Invalid invoice period'
            || error.message === 'Card billing cycle is not configured'
        )) {
            return (
                <main className="finance-page">
                    <Link href="/cards">← Voltar aos cartões</Link>
                    <h1>Fatura indisponível</h1>
                    <p>Confira as datas de fechamento e vencimento deste cartão.</p>
                </main>
            );
        }

        throw error;
    }

    const { invoice, payments, summary } = record;
    const card = await prisma.creditCard.findFirst({where:{id,userId:session.user.id},select:{name:true}});
    if(!card)notFound();
    const date=new Date(period+'-01T00:00:00Z');
    const closing=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),Math.min(invoice.closingDay,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate())));
    const adjustments = summarizeInvoiceAdjustments(invoice.lines);
    const statusLabels = {
        OPEN: 'Aberta',
        CLOSED: 'Fechada',
        PARTIALLY_PAID: 'Parcialmente paga',
        PAID: 'Quitada',
    };

    return (
        <main className="finance-page">
            <Link href="/cards">← Voltar aos cartões</Link>
            <h1>{card.name} · {date.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</h1>
            <Card padding="lg">
                <h2>Total previsto e registrado</h2>
                <p className="metric">{money(invoice.totalInCents)}</p>
                <p>Compras e parcelas: {money(adjustments.chargesInCents)}</p>
                <p>Créditos e estornos importados: {money(adjustments.creditsInCents)}</p>
                {adjustments.creditCount > 0 && (
                    <p>{adjustments.creditCount} lançamento(s) de crédito identificado(s) pelo valor negativo.</p>
                )}
                <p><strong>Status: {statusLabels[summary.status]}</strong></p>
                <p>Total pago: {money(summary.paidInCents)}</p>
                <p><strong>Saldo devedor: {money(summary.balanceInCents)}</strong></p>
                <p>Fechamento: {closing.toLocaleDateString('pt-BR',{timeZone:'UTC'})}</p>
                <p>
                    Vencimento: {invoice.dueDate.toLocaleDateString('pt-BR', {
                        timeZone: 'UTC',
                    })}
                </p>
                <p>
                    Essa é uma visão calculada. Não significa que o banco confirmou
                    o fechamento ou o pagamento da fatura.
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
                {payments.length === 0 && <p>Nenhum pagamento registrado.</p>}
                <ul className="valuation-history">
                    {payments.map((payment) => (
                        <li key={payment.id}>
                            {payment.paidAt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                            {' — '}
                            {money(payment.amountInCents)}
                        </li>
                    ))}
                </ul>
                <p>Esses pagamentos são declarações manuais, não confirmações bancárias.</p>
            </Card>
            <Card padding="lg">
                <h2>Compras e parcelas</h2>
                {invoice.lines.length === 0 && <p>Nenhum lançamento neste ciclo.</p>}
                <div className={styles.scroll}><table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Parcela</th><th>Valor</th><th>Origem</th></tr></thead><tbody>{invoice.lines.map(line=><tr key={line.id}><td>{line.date.toLocaleDateString('pt-BR',{timeZone:'UTC'})}</td><td>{line.description}</td><td>{line.category??'Não informada'}</td><td>{line.installmentLabel??'—'}</td><td className={styles.amount}>{money(line.amountInCents)}</td><td>{line.source==='MANUAL'?'Manual':'Transação do cartão'}</td></tr>)}</tbody></table></div>
            </Card>
        </main>
    );
}
