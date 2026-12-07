'use client';

import { useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { FormField } from '@/components/form-field';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { formatDate, formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import {
    InvoiceFileError,
    parseNubankInvoiceCsv,
    type ImportRow,
    type ParsedInvoice,
} from '@/modules/transactions/nubank-csv';
import styles from './invoice-import.module.css';

type Status = 'NEW' | 'DUPLICATE' | 'CONFLICT';
type Preview = ParsedInvoice & { status: Map<string, Status> };
const STATUS_LABELS: Record<Status, string> = { NEW: 'Novo', DUPLICATE: 'Já importado', CONFLICT: 'Conflito' };
const MAX_FILE_BYTES = 1024 * 1024;

const toPayload = ({ providerTransactionId, description, amountInCents, occurredAt }: ImportRow) => ({
    providerTransactionId,
    description,
    amountInCents,
    occurredAt,
});
const day = (date: string) => formatDate(new Date(date + 'T00:00:00Z'));
// File.text() is missing in older browsers (and jsdom); FileReader works everywhere.
const readText = (file: File) =>
    typeof file.text === 'function'
        ? file.text()
        : new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsText(file);
          });

/**
 * Imports a Nubank invoice exported as CSV into one card's invoice. The file is
 * read in the browser; only the parsed charges are sent, first to the preview
 * (nothing saved), then, after the user confirms, to the import.
 */
export function InvoiceImport({ cardId, period, closingDay }: { cardId: string; period: string; closingDay: number }) {
    const [open, setOpen] = useState(false);
    const [preview, setPreview] = useState<Preview | null>(null);
    const reading = useSubmitAction();
    const saving = useSubmitAction();
    const busy = reading.pending || saving.pending;

    function close() {
        setOpen(false);
        setPreview(null);
        reading.clear();
        saving.clear();
    }

    async function readFile(file: File | undefined) {
        setPreview(null);
        saving.clear();
        if (!file) return;
        await reading.run(
            async () => {
                if (file.size > MAX_FILE_BYTES) throw new Error('O arquivo passa de 1 MB.');
                let parsed: ParsedInvoice;
                try {
                    parsed = parseNubankInvoiceCsv(await readText(file), { period, closingDay });
                } catch (error) {
                    if (error instanceof InvoiceFileError) throw error;
                    throw new Error('Não foi possível ler o arquivo.');
                }
                if (parsed.rows.length === 0) {
                    setPreview({ ...parsed, status: new Map() });
                    return;
                }
                const response = await sendJson('/api/transactions/import-preview', {
                    body: { cardId, transactions: parsed.rows.map(toPayload) },
                    errorMessage: 'Não foi possível conferir os lançamentos.',
                    preferApiError: false,
                });
                const result = (await response.json()) as {
                    toImport: { providerTransactionId: string }[];
                    duplicates: { providerTransactionId: string }[];
                    conflicts: { candidate: { providerTransactionId: string } }[];
                };
                const status = new Map<string, Status>();
                result.toImport.forEach((r) => status.set(r.providerTransactionId, 'NEW'));
                result.duplicates.forEach((r) => status.set(r.providerTransactionId, 'DUPLICATE'));
                result.conflicts.forEach((r) => status.set(r.candidate.providerTransactionId, 'CONFLICT'));
                setPreview({ ...parsed, status });
            },
            { refresh: false },
        );
    }

    const fresh = preview?.rows.filter((r) => preview.status.get(r.providerTransactionId) === 'NEW') ?? [];
    const count = (status: Status) =>
        preview?.rows.filter((r) => preview.status.get(r.providerTransactionId) === status).length ?? 0;
    const outside = fresh.filter((r) => r.outsidePeriod).length;

    async function confirm() {
        await saving.run(async () => {
            const response = await sendJson('/api/transactions/import', {
                body: { cardId, transactions: fresh.map(toPayload) },
                errorMessage: 'Não foi possível importar os lançamentos. Confira a prévia e tente de novo.',
                preferApiError: false,
            });
            const { importedCount } = (await response.json()) as { importedCount: number };
            setPreview(null);
            return importedCount === 1 ? '1 lançamento importado.' : `${importedCount} lançamentos importados.`;
        });
    }

    return (
        <>
            <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
                Importar fatura
            </Button>
            {open && (
                <AppDialog title="Importar fatura do Nubank" size="lg" onClose={close} busy={busy}>
                    <div className={styles.import}>
                        <p>
                            No app do Nubank, exporte a fatura de {formatMonth(period)} em CSV e escolha o arquivo aqui.
                            Ele é lido no seu navegador; só os lançamentos vão para o servidor, e nada é salvo antes de
                            você confirmar.
                        </p>
                        <FormField label="Arquivo CSV da fatura">
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                disabled={busy}
                                onChange={(e) => void readFile(e.target.files?.[0])}
                            />
                        </FormField>
                        {reading.pending && <p role="status">Lendo o arquivo…</p>}
                        <p role="alert">{reading.error || saving.error}</p>
                        <FormFeedback message={saving.success} />
                        {preview && (
                            <>
                                <p className={styles.summary}>
                                    {fresh.length} novo(s) · {count('DUPLICATE')} já importado(s)
                                    {count('CONFLICT') > 0 && ` · ${count('CONFLICT')} em conflito`} ·{' '}
                                    {preview.skipped.length} ignorado(s)
                                </p>
                                {outside > 0 && (
                                    <p className={styles.warning}>
                                        {outside} lançamento(s) novo(s) não cai(em) na fatura de {formatMonth(period)} e
                                        vai(ão) aparecer em outra fatura deste cartão.
                                    </p>
                                )}
                                {preview.rows.length > 0 && (
                                    <div className={styles.table}>
                                        <DataTable label="Lançamentos encontrados no arquivo">
                                            <thead>
                                                <tr>
                                                    <th>Data</th>
                                                    <th>Descrição</th>
                                                    <th data-align="end">Valor</th>
                                                    <th>Situação</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {preview.rows.map((row) => (
                                                    <tr key={row.providerTransactionId}>
                                                        <td>{day(row.date)}</td>
                                                        <td>{row.description}</td>
                                                        <td data-align="end">
                                                            {formatCurrency(BigInt(row.amountInCents))}
                                                        </td>
                                                        <td>
                                                            {
                                                                STATUS_LABELS[
                                                                    preview.status.get(row.providerTransactionId) ??
                                                                        'NEW'
                                                                ]
                                                            }
                                                        </td>
                                                    </tr>
                                                ))}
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
                                    disabled={busy || fresh.length === 0}
                                    onClick={() => void confirm()}
                                >
                                    {fresh.length === 0
                                        ? 'Nada novo para importar'
                                        : fresh.length === 1
                                          ? 'Importar 1 lançamento'
                                          : `Importar ${fresh.length} lançamentos`}
                                </Button>
                            </>
                        )}
                    </div>
                </AppDialog>
            )}
        </>
    );
}
