'use client';

import { useState } from 'react';
import type { ImportCard } from '@/components/cards/expense-invoice-import';
import { FormFeedback } from '@/components/FormFeedback';
import { NewExpenseDialog } from '@/components/NewExpenseDialog';
import { Button } from '@/components/ecds-v1/compat';
import { PageHeader } from '@/components/page-header';

export function ExpenseHeader({
    categories,
    cards,
    month,
}: {
    categories: Array<{ id: string; name: string }>;
    cards: ImportCard[];
    month: string;
}) {
    const [open, setOpen] = useState(false);
    const [success, setSuccess] = useState('');

    return (
        <>
            <PageHeader
                title="Despesas"
                description="Gerencie e acompanhe suas despesas."
                actions={
                    <Button
                        type="button"
                        onClick={() => {
                            setSuccess('');
                            setOpen(true);
                        }}
                    >
                        Nova despesa
                    </Button>
                }
            />
            {open && (
                <NewExpenseDialog
                    cards={cards}
                    categories={categories}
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
