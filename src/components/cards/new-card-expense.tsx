'use client';

import { useRef, useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { ExpenseForm } from '@/components/ExpenseForm';
import { FormFeedback } from '@/components/FormFeedback';
import { Button } from '@/components/ecds-v1/compat';

/**
 * "Nova despesa" from the cards page: the same dialog as on Despesas, starting
 * on Crédito with the filtered card picked, so its purchases land on its invoice.
 */
export function NewCardExpense({
    cards,
    categories,
    cardId,
}: {
    cards: Array<{ id: string; name: string }>;
    categories: Array<{ id: string; name: string }>;
    cardId?: string;
}) {
    const [open, setOpen] = useState(false);
    const [success, setSuccess] = useState('');
    const dirty = useRef(false);
    const close = () => {
        dirty.current = false;
        setOpen(false);
    };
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
                <AppDialog title="Nova despesa" size="lg" onClose={close} isDirty={() => dirty.current}>
                    <ExpenseForm
                        cards={cards}
                        categories={categories}
                        defaults={{ paymentMethod: 'CREDIT', cardId }}
                        onSuccess={() => {
                            close();
                            setSuccess('Despesa registrada com sucesso.');
                        }}
                        onDirty={() => {
                            dirty.current = true;
                        }}
                    />
                </AppDialog>
            )}
            <FormFeedback message={success} />
        </>
    );
}
