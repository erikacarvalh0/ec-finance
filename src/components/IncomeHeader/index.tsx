'use client';

import { useRef, useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { FormFeedback } from '@/components/FormFeedback';
import { IncomeForm } from '@/components/finance/forms';
import { Button } from '@/components/ecds-v1/compat';

import { PageHeader } from '@/components/page-header';

export function IncomeHeader({ categories }: { categories: Array<{ id: string; name: string }> }) {
    const [open, setOpen] = useState(false);
    const [success, setSuccess] = useState('');
    const dirty = useRef(false);

    function closeDialog() {
        dirty.current = false;
        setOpen(false);
    }

    return (
        <>
            <PageHeader
                title="Entradas"
                description="Registre e acompanhe todas as suas receitas."
                actions={
                    <Button
                        type="button"
                        onClick={() => {
                            setSuccess('');
                            setOpen(true);
                        }}
                    >
                        Nova entrada
                    </Button>
                }
            />
            {open && (
                <AppDialog
                    title="Nova entrada"
                    size="lg"
                    onClose={closeDialog}
                    isDirty={() => dirty.current}
                    initialFocus='input[name="description"]'
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="5" width="18" height="14" rx="2" />
                            <path d="M12 8v8m-4-4h8" />
                        </svg>
                    }
                >
                    <IncomeForm
                        categories={categories}
                        onSuccess={() => {
                            closeDialog();
                            setSuccess('Entrada registrada com sucesso.');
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
