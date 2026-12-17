'use client';

import { useState } from 'react';
import type { ImportCard } from '@/components/cards/expense-invoice-import';
import { FormFeedback } from '@/components/FormFeedback';
import { NewExpenseDialog } from '@/components/NewExpenseDialog';
import { Button } from '@/components/ecds-v1/compat';

/**
 * "Nova despesa" from the cards page: the same dialog as on Despesas, opening on
 * "Importar fatura" with the filtered card picked (also in the form, on Crédito).
 */
export function NewCardExpense({
    cards,
    categories,
    cardId,
    month,
}: {
    cards: ImportCard[];
    categories: Array<{ id: string; name: string }>;
    cardId?: string;
    month: string;
}) {
    const [open, setOpen] = useState(false);
    const [success, setSuccess] = useState('');
    return (
        <>
            <Button
                type="button"
                onClick={() => {
                    setSuccess('');
                    setOpen(true);
                }}
            >
                Nova despesa
            </Button>
            {open && (
                <NewExpenseDialog
                    cards={cards}
                    categories={categories}
                    importing
                    cardId={cardId}
                    month={month}
                    onClose={() => setOpen(false)}
                    onSaved={(message) => {
                        setOpen(false);
                        setSuccess(message);
                    }}
                />
            )}
            <FormFeedback message={success} />
        </>
    );
}
