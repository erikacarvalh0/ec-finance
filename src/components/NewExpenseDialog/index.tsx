'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SettingsSwitch } from '@/components/SettingsSwitch';
import { ExpenseInvoiceImport, type ImportCard } from '@/components/cards/expense-invoice-import';
import { refreshServerData } from '@/components/server-render/watchdog';
import { AppDialog } from '@/components/app-dialog';
import { ExpenseForm } from '@/components/ExpenseForm';
import styles from './index.module.css';

/**
 * The "Nova despesa" dialog, the same on Despesas and on Cartões e faturas:
 * the expense form, or (with "Importar fatura" on) an invoice import. The page
 * owns the button that opens it and the confirmation shown after it closes.
 *
 * - `importing`: start with "Importar fatura" on (the cards page).
 * - `cardId`: the card picked in the import, and in the form when it starts on Crédito.
 * - `month`: the month of the page's filter, the invoice picked in the import.
 */
export function NewExpenseDialog({
    cards,
    categories,
    importing: startImporting = false,
    cardId,
    month,
    onClose,
    onSaved,
}: {
    cards: ImportCard[];
    categories: Array<{ id: string; name: string }>;
    importing?: boolean;
    cardId?: string;
    month: string;
    onClose: () => void;
    /** Called with the confirmation to show once the dialog is closed. */
    onSaved: (message: string) => void;
}) {
    const router = useRouter();
    const [importing, setImporting] = useState(startImporting);
    const [busy, setBusy] = useState(false);
    const dirty = useRef(false);

    return (
        <AppDialog
            title="Nova despesa"
            size="lg"
            onClose={onClose}
            busy={busy}
            isDirty={() => !importing && dirty.current}
            icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="M8 12h8" />
                </svg>
            }
        >
            <p className={styles.intro}>
                {importing
                    ? 'Importe as compras de uma fatura do Nubank (PDF ou CSV) ou do Porto Seguro (XLSX) para um cartão.'
                    : 'Registre uma nova despesa no seu controle financeiro.'}
            </p>
            <div className={styles.mode}>
                <SettingsSwitch label="Importar fatura" checked={importing} disabled={busy} onChange={setImporting} />
            </div>
            {importing ? (
                <ExpenseInvoiceImport
                    cards={cards}
                    cardId={cardId}
                    month={month}
                    onBusy={setBusy}
                    onImported={(message) => {
                        onSaved(message);
                        refreshServerData(router);
                    }}
                />
            ) : (
                <ExpenseForm
                    cards={cards}
                    categories={categories}
                    defaults={cardId ? { paymentMethod: 'CREDIT', cardId } : undefined}
                    onSuccess={() => onSaved('Despesa registrada com sucesso.')}
                    onDirty={() => {
                        dirty.current = true;
                    }}
                />
            )}
        </AppDialog>
    );
}
