'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Select } from '@/components/ecds-v1/compat';
import { MonthField } from '@/components/form-field/month-field';
import kit from '@/components/form-kit/fields.module.css';
import { currentDate } from '@/lib/local-date';
import { InvoiceImportPanel } from './invoice-import';
import styles from './expense-invoice-import.module.css';

export type ImportCard = { id: string; name: string; closingDay: number | null };

/**
 * The invoice that closed most recently on or before `today` (invoices are
 * named after the month they close in): the one a person usually imports.
 */
export function lastClosedPeriod(closingDay: number, today = currentDate()) {
    const [year, month, day] = today.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day >= Math.min(closingDay, lastDay)) return today.slice(0, 7);
    const previous = new Date(Date.UTC(year, month - 2, 1));
    return previous.toISOString().slice(0, 7);
}

/** "Importar fatura" inside the "Nova despesa" dialog: pick the card and the invoice, then import the file. */
export function ExpenseInvoiceImport({
    cards,
    cardId: initialCardId,
    onBusy,
    onImported,
}: {
    cards: ImportCard[];
    /** The card picked at first (e.g. the one the cards page is filtered by); else the first one. */
    cardId?: string;
    onBusy?: (busy: boolean) => void;
    onImported?: (message: string) => void;
}) {
    const usable = cards.filter((card): card is ImportCard & { closingDay: number } => card.closingDay !== null);
    const [cardId, setCardId] = useState(usable.find((item) => item.id === initialCardId)?.id ?? usable[0]?.id ?? '');
    const card = usable.find((item) => item.id === cardId);
    const [period, setPeriod] = useState(card ? lastClosedPeriod(card.closingDay) : '');

    if (!usable.length) {
        return (
            <p className={kit.intro}>
                Para importar uma fatura, cadastre o cartão com o dia de fechamento em{' '}
                <Link href="/cards">Cartões e faturas</Link>.
            </p>
        );
    }

    return (
        <div className={styles.import}>
            <div className={[kit.fields, kit.two].join(' ')}>
                <Select
                    name="import-card"
                    label="Cartão"
                    value={cardId}
                    onValueChange={(id) => {
                        setCardId(id);
                        const next = usable.find((item) => item.id === id);
                        if (next) setPeriod(lastClosedPeriod(next.closingDay));
                    }}
                    options={usable.map((item) => ({ value: item.id, label: item.name }))}
                />
                <MonthField
                    label="Fatura de"
                    name="import-period"
                    value={period}
                    onChange={(value) => value && setPeriod(value)}
                    required
                />
                <p className={[kit.hint, kit.wide].join(' ')}>
                    A fatura leva o nome do mês em que fecha. Este cartão fecha no dia {card?.closingDay}; já vem
                    escolhida a última fatura fechada.
                </p>
            </div>
            {card && period && (
                <InvoiceImportPanel
                    key={card.id + period}
                    cardId={card.id}
                    period={period}
                    closingDay={card.closingDay}
                    onBusy={onBusy}
                    onImported={onImported}
                />
            )}
        </div>
    );
}
