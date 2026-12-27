'use client';

import { useEffect, useState } from 'react';
import { Input } from '@erikacarvalho/design-system/Input';
import { AppDialog } from '@/components/app-dialog';
import { CategoryBadge } from '@/components/category-badge';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ecds-v1/compat';
import { anyText } from '@/components/form-kit/any-text';
import { FileInput } from '@/components/form-kit/file-input';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { formatDate, formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import {
    sumRows,
    type ImportRow,
    type InvoiceStatement,
    type ParsedInvoice,
} from '@/modules/transactions/invoice-rows';
import {
    fetchPaymentMatch,
    keepForLater,
    PreviousPayment,
    recordPayments,
    type PaymentMatch,
} from './previous-payment';
import styles from './invoice-import.module.css';
import { utcDate } from '@/lib/period';

type Status = 'NEW' | 'DUPLICATE' | 'CONFLICT';
type Parsed = ParsedInvoice & { statement?: InvoiceStatement };
type Category = { id: string | null; name: string; color: string };
type Preview = Parsed & {
    status: Map<string, Status>;
    categories: Map<string, Category>;
    /** What the payments in the file mean for the previous invoice; null when there are none. */
    payment: PaymentMatch | null;
};
const STATUS_LABELS: Record<Status, string> = { NEW: 'Novo', DUPLICATE: 'Já importado', CONFLICT: 'Conflito' };

const toPayload = ({ providerTransactionId, description, amountInCents, occurredAt, category }: ImportRow) => ({
    providerTransactionId,
    description,
    amountInCents,
    occurredAt,
    ...(category ? { category } : {}),
});
const day = (date: string) => formatDate(utcDate(date));

const ACCEPT = [
    '.pdf,application/pdf',
    '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.csv,text/csv',
    '.ofx',
].join(',');

/** A protected PDF: the panel asks for its password. */
class PasswordNeeded extends Error {}

/** The server reads the file, in memory: the format and the bank are found there, and nothing is stored. */
async function readInvoice(file: File, password: string, period: string, closingDay: number): Promise<Parsed> {
    const form = new FormData();
    form.set('file', file);
    form.set('period', period);
    form.set('closingDay', String(closingDay));
    if (password) form.set('password', password);
    const response = await fetch('/api/transactions/import-file', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
    });
    const body = (await response.json().catch(() => null)) as
        (Parsed & { error?: string; needsPassword?: boolean }) | null;
    if (response.ok && body) return body;
    const message = response.status === 422 && body?.error ? body.error : 'Não foi possível ler o arquivo.';
    throw body?.needsPassword ? new PasswordNeeded(message) : new Error(message);
}

/** The invoice page's "Importar fatura" button and its dialog. */
export function InvoiceImport({ cardId, period, closingDay }: { cardId: string; period: string; closingDay: number }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    return (
        <>
            <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
                Importar fatura
            </Button>
            {open && (
                <AppDialog title="Importar fatura" size="lg" onClose={() => setOpen(false)} busy={busy}>
                    <InvoiceImportPanel cardId={cardId} period={period} closingDay={closingDay} onBusy={setBusy} />
                </AppDialog>
            )}
        </>
    );
}

/**
 * Imports an invoice, from any bank and in any of the formats they export, into one card's invoice.
 * Only the parsed lines are sent, first to the preview (nothing saved), then,
 * after the user confirms, to the import. Used in the invoice page's dialog and
 * in the "Nova despesa" dialog.
 */
export function InvoiceImportPanel({
    cardId,
    period,
    closingDay,
    onBusy,
    onImported,
}: {
    cardId: string;
    period: string;
    closingDay: number;
    /** Reports reading/saving, so the dialog stays open meanwhile. */
    onBusy?: (busy: boolean) => void;
    /** Called with the confirmation message after an import. */
    onImported?: (message: string) => void;
}) {
    const [preview, setPreview] = useState<Preview | null>(null);
    const [payPrevious, setPayPrevious] = useState(false);
    /** The protected PDF waiting for its password. */
    const [locked, setLocked] = useState<File | null>(null);
    const [password, setPassword] = useState('');
    const reading = useSubmitAction();
    const saving = useSubmitAction();
    const busy = reading.pending || saving.pending;
    // The dialog may close once the import is saved, even while the page refreshes behind it.
    const busyDialog = reading.pending || saving.running;
    useEffect(() => onBusy?.(busyDialog), [busyDialog, onBusy]);

    async function readFile(file: File | undefined, filePassword = '') {
        setPreview(null);
        if (!filePassword) {
            setLocked(null);
            setPassword('');
        }
        saving.clear();
        if (!file) return;
        await reading.run(
            async () => {
                const parsed = await readInvoice(file, filePassword, period, closingDay).catch((error) => {
                    if (error instanceof PasswordNeeded) setLocked(file);
                    throw error;
                });
                setLocked(null);
                // Mostly purchases of another invoice: the wrong month was picked, so "previous" would be wrong too.
                const otherMonth = parsed.rows.filter((r) => r.outsidePeriod).length * 2 > parsed.rows.length;
                const payment =
                    parsed.payments.length > 0 && !otherMonth
                        ? await fetchPaymentMatch(cardId, period, parsed.payments)
                        : null;
                setPayPrevious(payment?.status === 'SETTLES' || payment?.status === 'NO_INVOICE');
                if (parsed.rows.length === 0) {
                    setPreview({ ...parsed, status: new Map(), categories: new Map(), payment });
                    return;
                }
                const response = await sendJson('/api/transactions/import-preview', {
                    body: { cardId, transactions: parsed.rows.map(toPayload) },
                    errorMessage: 'Não foi possível conferir os lançamentos.',
                    preferApiError: false,
                });
                const result = (await response.json()) as {
                    toImport: { providerTransactionId: string; suggestedCategory?: Category | null }[];
                    duplicates: { providerTransactionId: string }[];
                    conflicts: { candidate: { providerTransactionId: string } }[];
                };
                const status = new Map<string, Status>();
                result.toImport.forEach((r) => status.set(r.providerTransactionId, 'NEW'));
                result.duplicates.forEach((r) => status.set(r.providerTransactionId, 'DUPLICATE'));
                result.conflicts.forEach((r) => status.set(r.candidate.providerTransactionId, 'CONFLICT'));
                const categories = new Map(
                    result.toImport.flatMap((r) =>
                        r.suggestedCategory ? [[r.providerTransactionId, r.suggestedCategory] as const] : [],
                    ),
                );
                setPreview({ ...parsed, status, categories, payment });
            },
            { refresh: false },
        );
    }

    const fresh = preview?.rows.filter((r) => preview.status.get(r.providerTransactionId) === 'NEW') ?? [];
    const count = (status: Status) =>
        preview?.rows.filter((r) => preview.status.get(r.providerTransactionId) === status).length ?? 0;
    const outside = fresh.filter((r) => r.outsidePeriod).length;
    const suggested = [...(preview?.categories.values() ?? [])];
    const newCategories = [...new Set(suggested.filter((c) => c.id === null).map((c) => c.name))];
    const statement = preview?.statement;
    const cards = preview?.cards ?? [];

    const payment = payPrevious ? preview?.payment : null;

    async function confirm() {
        await saving.run(async () => {
            let message = '';
            if (fresh.length > 0) {
                const response = await sendJson('/api/transactions/import', {
                    body: { cardId, period, transactions: fresh.map(toPayload) },
                    errorMessage: 'Não foi possível importar os lançamentos. Confira a prévia e tente de novo.',
                    preferApiError: false,
                });
                const { importedCount, fixedCount, replacedTotal } = (await response.json()) as {
                    importedCount: number;
                    fixedCount?: number;
                    replacedTotal?: boolean;
                };
                message = importedCount === 1 ? '1 lançamento importado.' : `${importedCount} lançamentos importados.`;
                if (fixedCount)
                    message +=
                        fixedCount === 1 ? ' 1 veio marcado como fixo.' : ` ${fixedCount} vieram marcados como fixos.`;
                if (replacedTotal) message += ' Eles substituíram o registro só do total desta fatura.';
            }
            if (payment) {
                try {
                    const recorded = await (payment.status === 'NO_INVOICE'
                        ? keepForLater(cardId, period, payment)
                        : recordPayments(cardId, payment));
                    message = [message, recorded].filter(Boolean).join(' ');
                } catch (error) {
                    // The purchases are already saved: say so instead of reporting the whole import as failed.
                    if (!message) throw error;
                    message += ` ${(error as Error).message}`;
                }
            }
            setPreview(null);
            onImported?.(message);
            return message;
        });
    }

    return (
        <div className={styles.import}>
            <p>
                Escolha a fatura do cartão, de qualquer banco: o PDF que chega por e-mail ou é baixado no app, ou o
                arquivo em Excel (XLSX), CSV ou OFX. Ele só é lido para montar a prévia e não fica guardado; nada é
                salvo antes de você confirmar.
            </p>
            <FileInput
                label="Arquivo da fatura (PDF, XLSX, CSV ou OFX)"
                accept={ACCEPT}
                disabled={busy}
                onFile={(file) => void readFile(file)}
            />
            {reading.pending && <p role="status">Lendo o arquivo…</p>}
            <p role="alert">{reading.error || saving.error}</p>
            {locked && (
                <div
                    className={styles.password}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
                        event.preventDefault();
                        if (password && !busy) void readFile(locked, password);
                    }}
                >
                    <Input
                        name="pdfPassword"
                        label="Senha do PDF"
                        type="password"
                        validate={anyText}
                        onValueChange={setPassword}
                    />
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={busy || !password}
                        onClick={() => void readFile(locked, password)}
                    >
                        Abrir fatura
                    </Button>
                </div>
            )}
            {preview && (
                <>
                    <p className={styles.summary}>
                        {fresh.length} novo(s) · {count('DUPLICATE')} já importado(s)
                        {count('CONFLICT') > 0 && ` · ${count('CONFLICT')} em conflito`} · {preview.skipped.length}{' '}
                        ignorado(s)
                    </p>
                    {cards.length > 0 && (
                        <p className={styles.note}>
                            {cards.length === 1
                                ? `Cartão na fatura: final ${cards[0]}.`
                                : `Cartões na fatura: finais ${new Intl.ListFormat('pt-BR').format(cards)}. Os lançamentos de todos entram neste cartão.`}
                        </p>
                    )}
                    {statement?.totalInCents &&
                        (statement.totalInCents === statement.readTotalInCents ? (
                            <p className={styles.check}>
                                Conferido: os lançamentos somam {formatCurrency(BigInt(statement.totalInCents))}, o
                                total da fatura.
                            </p>
                        ) : (
                            <p className={styles.warning}>
                                Os lançamentos lidos somam {formatCurrency(BigInt(statement.readTotalInCents))}, mas a
                                fatura diz {formatCurrency(BigInt(statement.totalInCents))}. Confira a lista antes de
                                importar.
                            </p>
                        ))}
                    {statement && !statement.totalInCents && (
                        <p className={styles.warning}>
                            Não encontrei o total da fatura no arquivo. Os lançamentos lidos somam{' '}
                            {formatCurrency(BigInt(statement.readTotalInCents))}: compare com a sua fatura antes de
                            importar.
                        </p>
                    )}
                    {!statement && preview.rows.length > 0 && (
                        <p className={styles.note}>
                            Este arquivo não traz o total da fatura. Os lançamentos lidos somam{' '}
                            {formatCurrency(BigInt(sumRows(preview.rows)))}: compare com a sua fatura antes de importar.
                        </p>
                    )}
                    {outside > 0 && (
                        <p className={styles.warning}>
                            {outside} lançamento(s) novo(s) não cai(em) na fatura de {formatMonth(period)} e vai(ão)
                            aparecer em outra fatura deste cartão.
                            {statement?.suggestedClosingDay &&
                                ` O cartão está com fechamento no dia ${closingDay}, mas esta fatura segue o dia ${statement.suggestedClosingDay}: ajuste o cartão antes de importar.`}
                        </p>
                    )}
                    {fresh.length > 0 && (
                        <p className={styles.note}>
                            As categorias são sugestões, pelas suas despesas anteriores e pelo nome da loja. Você pode
                            mudá-las depois em Despesas, e a próxima fatura segue a sua escolha.
                            {newCategories.length > 0 && ` Serão criadas: ${newCategories.join(', ')}.`}
                        </p>
                    )}
                    {preview.payment && (
                        <PreviousPayment
                            match={preview.payment}
                            checked={payPrevious}
                            disabled={busy}
                            onChange={setPayPrevious}
                        />
                    )}
                    {preview.rows.length > 0 && (
                        <div className={styles.table}>
                            <DataTable label="Lançamentos encontrados no arquivo" cards>
                                <thead>
                                    <tr>
                                        <th scope="col">Data</th>
                                        <th scope="col">Descrição</th>
                                        <th scope="col">Categoria</th>
                                        <th scope="col" data-align="end">
                                            Valor
                                        </th>
                                        <th scope="col">Situação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {preview.rows.map((row) => {
                                        const category = preview.categories.get(row.providerTransactionId);
                                        const status = preview.status.get(row.providerTransactionId) ?? 'NEW';
                                        return (
                                            <tr key={row.providerTransactionId}>
                                                <td data-card="start" data-label="Data">
                                                    {day(row.date)}
                                                </td>
                                                <td data-card="title">
                                                    {row.description}
                                                    {row.foreignAmount && (
                                                        <small className={styles.foreign}>{row.foreignAmount}</small>
                                                    )}
                                                </td>
                                                <td data-card="tags" className={styles.category}>
                                                    {category ? (
                                                        <CategoryBadge name={category.name} color={category.color} />
                                                    ) : status === 'NEW' ? (
                                                        <CategoryBadge name="Sem categoria" />
                                                    ) : (
                                                        '—'
                                                    )}
                                                </td>
                                                <td data-card="amount" data-align="end">
                                                    {formatCurrency(BigInt(row.amountInCents))}
                                                </td>
                                                <td data-card="status">{STATUS_LABELS[status]}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </DataTable>
                        </div>
                    )}
                    {preview.skipped.length > 0 && (
                        <details>
                            <summary>Linhas ignoradas ({preview.skipped.length})</summary>
                            <ul>
                                {preview.skipped.map((s) => (
                                    <li key={s.line}>
                                        Linha {s.line}: {s.description}. {s.reason}
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                    {count('CONFLICT') > 0 && (
                        <p className={styles.warning}>
                            Lançamentos em conflito já foram importados com outros dados e ficam de fora.
                        </p>
                    )}
                    <Button
                        type="button"
                        disabled={busy || (fresh.length === 0 && !payment)}
                        onClick={() => void confirm()}
                    >
                        {fresh.length === 0
                            ? payment
                                ? payment.status === 'NO_INVOICE'
                                    ? 'Salvar aviso'
                                    : 'Registrar pagamento'
                                : 'Nada novo para importar'
                            : fresh.length === 1
                              ? 'Importar 1 lançamento'
                              : `Importar ${fresh.length} lançamentos`}
                    </Button>
                </>
            )}
        </div>
    );
}
