'use client';

import { useRef, useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { FormFeedback } from '@/components/FormFeedback';
import { ExpenseForm } from '@/components/ExpenseForm';
import { Button } from '@/components/ecds-v1/compat';

import styles from './index.module.css';
import { PageHeader } from '@/components/page-header';

export function ExpenseHeader({
    categories,
    cards,
}: {
    categories: Array<{ id: string; name: string }>;
    cards: Array<{ id: string; name: string }>;
}) {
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
                <AppDialog
                    title="Nova despesa"
                    size="lg"
                    onClose={closeDialog}
                    isDirty={() => dirty.current}
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="5" width="18" height="14" rx="2" />
                            <path d="M8 12h8" />
                        </svg>
                    }
                >
                    <p className={styles.intro}>Registre uma nova despesa no seu controle financeiro.</p>
                    <ExpenseForm
                        cards={cards}
                        categories={categories}
                        onSuccess={() => {
                            closeDialog();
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
